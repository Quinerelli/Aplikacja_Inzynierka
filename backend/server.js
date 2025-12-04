// backend/server.js
import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import cookieParser from "cookie-parser";
import { createClient } from "@supabase/supabase-js";

dotenv.config();

// ----------------------------------
// ENV
// ----------------------------------
const {
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_KEY,
    PORT = 5000,

    COOKIE_NAME_ACCESS = "supa_access",
    COOKIE_NAME_REFRESH = "supa_refresh",
    COOKIE_SECRET = "change_me",
    COOKIE_DOMAIN = "localhost",
    COOKIE_SECURE = "false",
    COOKIE_SAMESITE = "lax",

    ACCESS_TOKEN_MAXAGE = 3600,
    REFRESH_TOKEN_MAXAGE = 1209600,
} = process.env;

const COOKIE_SECURE_BOOL = COOKIE_SECURE === "true";

// ----------------------------------
// APP SETUP
// ----------------------------------
const app = express();
app.use(express.json());
app.use(cookieParser(COOKIE_SECRET));

app.use(
    cors({
        origin: "http://localhost:5173",
        credentials: true,
    })
);

const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

// ----------------------------------
// COOKIE OPTIONS
// ----------------------------------
const accessCookie = {
    httpOnly: true,
    secure: COOKIE_SECURE_BOOL,
    sameSite: COOKIE_SAMESITE,
    domain: COOKIE_DOMAIN === "localhost" ? undefined : COOKIE_DOMAIN,
    maxAge: ACCESS_TOKEN_MAXAGE * 1000,
    path: "/",
};

const refreshCookie = {
    httpOnly: true,
    secure: COOKIE_SECURE_BOOL,
    sameSite: COOKIE_SAMESITE,
    domain: COOKIE_DOMAIN === "localhost" ? undefined : COOKIE_DOMAIN,
    maxAge: REFRESH_TOKEN_MAXAGE * 1000,
    path: "/",
};

// ----------------------------------
// HELPERS
// ----------------------------------
async function getUserFromCookies(req) {
    const token = req.cookies[COOKIE_NAME_ACCESS];
    if (!token) return null;

    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        global: { headers: { Authorization: `Bearer ${token}` } },
    });

    const { data } = await client.auth.getUser();
    return data?.user || null;
}

// FIXED ensureUserRow – with return and error logging
async function ensureUserRow(user) {
    if (!user) return null;

    const { data: exists, error } = await supabaseAdmin
        .from("users")
        .select("id")
        .eq("id", user.id)
        .maybeSingle();

    if (error) console.error("ensureUserRow select error:", error);

    if (!exists) {
        const { error: insertErr } = await supabaseAdmin
            .from("users")
            .insert({
                id: user.id,
                email: user.email,
            });
        if (insertErr) console.error("ensureUserRow insert error:", insertErr);
    }

    return user; // IMPORTANT ← fixes auto-logout
}

async function getUserAndFamily(req) {
    const user = await getUserFromCookies(req);
    if (!user) return { user: null, familyId: null, member: null, members: [] };

    // 1. znajdz profil powiązany z user_id
    const { data: member } = await supabaseAdmin
        .from("family_members")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

    let familyId = member?.family_id || null;

    // 2. jeśli nie znaleziono profilu → znajdz rodzinę dla której user jest ownerem
    if (!familyId) {
        const { data: fam } = await supabaseAdmin
            .from("families")
            .select("id")
            .eq("created_by", user.id)
            .maybeSingle();

        familyId = fam?.id || null;
    }

    if (!familyId) {
        return { user, familyId: null, member: member || null, members: [] };
    }

    // 3. pobierz WSZYSTKICH członków rodziny
    const { data: members } = await supabaseAdmin
        .from("family_members")
        .select("*")
        .eq("family_id", familyId)
        .order("id", { ascending: true });

    return { user, familyId, member: member || null, members: members || [] };
}

async function getActiveProfile(req) {
    const profileId = req.cookies["active_profile"];
    if (!profileId) return null;

    const { data: profile } = await supabaseAdmin
        .from("family_members")
        .select("*")
        .eq("id", profileId)
        .maybeSingle();

    return profile || null;
}

// 👉 pomocnik: który profil ma być używany jako "aktor"
async function getActorProfile(req, user, familyId) {
    // 1) najpierw cookie active_profile
    let profile = await getActiveProfile(req);
    if (profile && profile.family_id === familyId) {
        return profile;
    }

    // 2) fallback – profil przypisany do user_id w tej rodzinie
    const { data: fallback } = await supabaseAdmin
        .from("family_members")
        .select("*")
        .eq("user_id", user.id)
        .eq("family_id", familyId)
        .maybeSingle();

    return fallback || null;
}

// ========================================================================
// NOTIFICATIONS — HELPERS
// ========================================================================
async function sendNotificationToProfile({
                                             profileId,
                                             familyId,
                                             type,
                                             title,
                                             message,
                                             taskId = null
                                         }) {
    if (!profileId) return;

    const { error } = await supabaseAdmin
        .from("notifications")
        .insert({
            recipient_profile_id: profileId,
            family_id: familyId,
            type,
            title,
            message,
            task_id: taskId,
            read_at: null
        });

    if (error) console.error("sendNotificationToProfile error:", error);
}

async function notifyFamilyExcept(familyId, exceptProfileId, notif) {
    const { data: members } = await supabaseAdmin
        .from("family_members")
        .select("id")
        .eq("family_id", familyId);

    if (!members) return;

    for (const m of members) {
        if (m.id === exceptProfileId) continue;

        await supabaseAdmin.from("notifications").insert({
            family_id: familyId,
            recipient_profile_id: m.id,
            type: notif.type,
            title: notif.title,
            message: notif.message,
            task_id: notif.taskId || null,
            is_read: false,
            read_at: null
        });
    }
}



// ----------------------------------
// AUTH: SIGNUP
// ----------------------------------
app.post("/auth/signup", async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password)
        return res.status(400).json({ error: "Email and password required" });

    const { data, error } = await supabaseAdmin.auth.signUp({
        email,
        password,
    });

    if (error) return res.status(400).json({ error: error.message });

    return res.json({ message: "Account created", userId: data.user.id });
});

// ----------------------------------
// AUTH: LOGIN (STABILNA WERSJA)
// ----------------------------------
app.post("/auth/login", async (req, res) => {
    const { email, password } = req.body;

    const { data, error } = await supabaseAdmin.auth.signInWithPassword({
        email,
        password,
    });

    if (error) return res.status(401).json({ error: error.message });

    const { access_token, refresh_token, user } = data.session;

    // ensure row in "users"
    const safeUser = await ensureUserRow(user);
    if (!safeUser) {
        return res.status(500).json({ error: "User row creation failed" });
    }

    // set session cookies
    res.cookie(COOKIE_NAME_ACCESS, access_token, accessCookie);
    res.cookie(COOKIE_NAME_REFRESH, refresh_token, refreshCookie);

    // wyczyszczenie starego profilu
    res.clearCookie("active_profile", { path: "/" });

    // znajdź profile dla tego usera (informacyjnie)
    const { data: profiles } = await supabaseAdmin
        .from("family_members")
        .select("id, name, role, avatar_color, family_id")
        .eq("user_id", user.id);

    res.json({
        message: "Logged in",
        user: { id: user.id, email: user.email },
        profiles: profiles || [],
    });
});

// ----------------------------------
// AUTH: ME
// ----------------------------------
app.get("/auth/me", async (req, res) => {
    const user = await getUserFromCookies(req);
    if (!user) return res.status(401).json({ error: "No session" });

    // upewnij się że user istnieje w tabeli users
    await ensureUserRow(user);

    // pobierz profil użytkownika (family_members)
    const { data: member } = await supabaseAdmin
        .from("family_members")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

    let familyId = null;

    if (member) {
        familyId = member.family_id;
    } else {
        // może user jest właścicielem rodziny
        const { data: families } = await supabaseAdmin
            .from("families")
            .select("id")
            .eq("created_by", user.id);

        if (families?.length > 0) {
            familyId = families[0].id;
        }
    }

    // pobierz wszystkie profile rodziny
    let profiles = [];
    if (familyId) {
        const { data: p } = await supabaseAdmin
            .from("family_members")
            .select("id, name, avatar_color, role, user_id")
            .eq("family_id", familyId)
            .order("id", { ascending: true });

        profiles = p || [];
    }

    return res.json({
        user: { id: user.id, email: user.email },
        familyId,
        profiles
    });
});

// ----------------------------------
// AUTH: LOGOUT
// ----------------------------------
app.post("/auth/logout", async (req, res) => {
    res.clearCookie(COOKIE_NAME_ACCESS, accessCookie);
    res.clearCookie(COOKIE_NAME_REFRESH, refreshCookie);
    res.clearCookie("active_profile", { path: "/" });
    res.json({ message: "Logged out" });
});

// ========================================================================
// FAMILIES
// ========================================================================
app.post("/families", async (req, res) => {
    const { user } = await getUserAndFamily(req);
    if (!user) return res.status(401).json({ error: "No session" });

    const { name, members } = req.body;
    if (!name) return res.status(400).json({ error: "Family name required" });

    const { data: fam, error: famErr } = await supabaseAdmin
        .from("families")
        .insert({ name })
        .select("id")
        .single();

    if (famErr) return res.status(500).json({ error: "Failed to create family" });

    const rows = members.map((m) => ({
        family_id: fam.id,
        user_id: m.user_id || null,
        name: m.name,
        role: m.role,
        avatar_color: m.avatar_color,
    }));

    await supabaseAdmin.from("family_members").insert(rows);

    res.json({ message: "Family created", familyId: fam.id });
});


app.get("/families/me", async (req, res) => {
    const user = await getUserFromCookies(req);
    if (!user) return res.status(401).json({ error: "No session" });

    // 1️⃣ znajdź profil powiązany z user_id
    const { data: member } = await supabaseAdmin
        .from("family_members")
        .select("family_id")
        .eq("user_id", user.id)
        .maybeSingle();

    // jeśli nie ma profilu → user może być twórcą rodziny
    if (!member) {
        const { data: fam } = await supabaseAdmin
            .from("families")
            .select("id, name")
            .eq("created_by", user.id)
            .maybeSingle();

        if (!fam) return res.json({ families: [] });

        return res.json({
            families: [{ family_id: fam.id, families: { name: fam.name } }]
        });
    }

    // 2️⃣ normalny przypadek — user ma wiersz w family_members
    const { data: famData } = await supabaseAdmin
        .from("families")
        .select("id, name")
        .eq("id", member.family_id)
        .maybeSingle();

    return res.json({
        families: [{ family_id: famData.id, families: { name: famData.name } }]
    });
});

app.get("/families/me/members", async (req, res) => {
    const user = await getUserFromCookies(req);
    if (!user) return res.status(401).json({ error: "No session" });

    // najpierw znajdujemy rodzinę użytkownika
    const { data: member } = await supabaseAdmin
        .from("family_members")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

    if (!member) {
        return res.json({ members: [] });
    }

    // teraz pobieramy wszystkich członków tej rodziny
    const { data: members } = await supabaseAdmin
        .from("family_members")
        .select("id, name, role, avatar_color, user_id")
        .eq("family_id", member.family_id)
        .order("id", { ascending: true });

    return res.json({ members: members || [] });
});

// ========================================================================
// AUTO FAIL OVERDUE TASKS
// ========================================================================
async function autoFailOverdueTasks(familyId) {
    // Supabase timestamp without time zone — usuwa końcówkę Z
    const utcNow = new Date().toISOString().slice(0, 19);

    // pobierz tylko te taski, które MAJĄ due_date
    const { data: overdue } = await supabaseAdmin
        .from("tasks")
        .select("id, reward_points, due_date")
        .eq("family_id", familyId)
        .in("status", ["unassigned", "assigned"])
        .not("due_date", "is", null)
        .lt("due_date", utcNow);

    if (!overdue || overdue.length === 0) return;

    const ids = overdue.map(t => t.id);

    // ustaw FAILED
    await supabaseAdmin
        .from("tasks")
        .update({ status: "failed" })
        .in("id", ids);

    // odejmij punkty wykonawcy
    for (const task of overdue) {
        const reward = task.reward_points || 10;

        const { data: lastAssign } = await supabaseAdmin
            .from("task_assignments")
            .select("profile_id")
            .eq("task_id", task.id)
            .order("assigned_at", { ascending: false })
            .limit(1)
            .maybeSingle();

        if (lastAssign?.profile_id) {
            await supabaseAdmin.rpc("increment_points", {
                profile_id: lastAssign.profile_id,
                amount: -reward
            });
        }
    }

    // historia
    const events = ids.map(id => ({
        task_id: id,
        user_id: null,
        profile_id: null,
        action: "failed",
    }));

    await supabaseAdmin.from("task_history").insert(events);
}


// ========================================================================
// CHORES — ACTIVE TASKS
// ========================================================================
app.get("/chores", async (req, res) => {
    const { user, familyId } = await getUserAndFamily(req);
    if (!user) return res.status(401).json({ error: "No session" });
    if (!familyId) return res.json({ chores: [] });

    await autoFailOverdueTasks(familyId);

    // pobieramy zadania z info o created_by_profile
    const { data: tasks } = await supabaseAdmin
        .from("tasks")
        .select("*")
        .eq("family_id", familyId)
        .in("status", ["unassigned", "assigned", "in_progress"])
        .order("due_date", { ascending: true });

    if (!tasks || tasks.length === 0) {
        return res.json({ chores: [] });
    }

    const ids = tasks.map((t) => t.id);

    // pobieramy assigny (teraz oparte na profile_id)
    const { data: assigns } = await supabaseAdmin
        .from("task_assignments")
        .select("*")
        .in("task_id", ids);

    // pobieramy profile rodziny (family_members)
    const { data: members } = await supabaseAdmin
        .from("family_members")
        .select("*")
        .eq("family_id", familyId);

    // mapowanie profil_id → profil
    const memberMap = new Map();
    (members || []).forEach((m) => {
        memberMap.set(m.id, m);
    });

    // budujemy finalny response
    const output = tasks.map((t) => {
        const taskAssigns = (assigns || []).filter(a => a.task_id === t.id);

        return {
            ...t,
            assignees: taskAssigns.map((row) => ({
                ...row,
                member: row.profile_id
                    ? memberMap.get(row.profile_id) || null
                    : null,
            })),
        };
    });

    const { data: leaderboard } = await supabaseAdmin
        .from("family_members")
        .select("id, name, avatar_color, points")
        .eq("family_id", familyId)
        .order("points", { ascending: false });

    res.json({
        chores: output,
        leaderboard: leaderboard || []
    });
});


// CREATE TASK
app.post("/chores", async (req, res) => {
    const { user, familyId } = await getUserAndFamily(req);
    if (!user) return res.status(401).json({ error: "No session" });
    if (!familyId) return res.status(400).json({ error: "No family" });

    const { title, description, due_date, assignee_member_id, reward_points = 10 } = req.body;
    if (!title) return res.status(400).json({ error: "Title required" });

    let status = assignee_member_id ? "assigned" : "unassigned";

    // 👉 profil, który tworzy zadanie
    const actorProfile = await getActorProfile(req, user, familyId);

    const { data: task, error } = await supabaseAdmin
        .from("tasks")
        .insert({
            family_id: familyId,
            created_by: user.id,
            created_by_profile: actorProfile ? actorProfile.id : null, // NEW
            title,
            description,
            due_date,
            status,
            reward_points,
        })
        .select("*")
        .single();

    if (error) {
        console.error("CREATE TASK ERROR:", error);
        return res.status(500).json({ error: error.message });
    }

    // jeżeli przy tworzeniu od razu przypisane
    if (assignee_member_id) {
        const { data: mem } = await supabaseAdmin
            .from("family_members")
            .select("*")
            .eq("id", assignee_member_id)
            .maybeSingle();

        if (mem) {
            await supabaseAdmin.from("task_assignments").insert({
                task_id: task.id,
                user_id: mem.user_id || null,   // może być null dla child
                profile_id: mem.id,             // NEW: zawsze ID profilu
                assigned_at: new Date().toISOString(),
            });
        }
    }

    await supabaseAdmin.from("task_history").insert({
        task_id: task.id,
        user_id: user.id,
        profile_id: actorProfile ? actorProfile.id : null,  // NEW
        action: "created",
    });

    // notify family members except author
    await notifyFamilyExcept(familyId, actorProfile?.id, {
        type: "chore_created",
        title: "New Task Created",
        message: `${actorProfile?.name || "Someone"} created a new task: ${title}`,
        taskId: task.id
    });


    res.json({ message: "Task created", task });
});

// TAKE TASK
app.post("/chores/:id/take", async (req, res) => {
    const { user, familyId } = await getUserAndFamily(req);
    if (!user) return res.status(401).json({ error: "No session" });
    if (!familyId) return res.status(400).json({ error: "No family" });

    const taskId = Number(req.params.id);
    if (!taskId) return res.status(400).json({ error: "Bad task id" });

    const actorProfile = await getActorProfile(req, user, familyId);
    if (!actorProfile) {
        return res.status(400).json({ error: "No active profile" });
    }

    await supabaseAdmin.from("task_assignments").insert({
        task_id: taskId,
        user_id: user.id,
        profile_id: actorProfile.id, // NEW
        assigned_at: new Date().toISOString(),
    });

    await supabaseAdmin.from("tasks").update({ status: "assigned" }).eq("id", taskId);

    await supabaseAdmin.from("task_history").insert({
        task_id: taskId,
        user_id: user.id,
        profile_id: actorProfile.id, // NEW
        action: "taken",
    });

    // notify task creator (the person who created the task)
    const { data: tCreator } = await supabaseAdmin
        .from("tasks")
        .select("created_by_profile")
        .eq("id", taskId)
        .maybeSingle();

    if (tCreator?.created_by_profile && tCreator.created_by_profile !== actorProfile.id) {
        await supabaseAdmin.from("notifications").insert({
            recipient_profile_id: tCreator.created_by_profile,
            family_id: familyId,
            type: "chore_taken",
            title: "Task Accepted",
            message: `${actorProfile.name} took the task.`,
            task_id: taskId
        });
    }


    res.json({ ok: true });
});

// ========================================================================
// COMPLETE TASK — poprawiona wersja
// ========================================================================
app.post("/chores/:id/complete", async (req, res) => {
    const { user, familyId } = await getUserAndFamily(req);
    if (!user) return res.status(401).json({ error: "No session" });
    if (!familyId) return res.status(400).json({ error: "No family" });

    const taskId = Number(req.params.id);
    if (!taskId) return res.status(400).json({ error: "Bad task id" });

    const now = new Date().toISOString();

    // kto był przypisany
    const { data: assignment } = await supabaseAdmin
        .from("task_assignments")
        .select("*")
        .eq("task_id", taskId)
        .order("assigned_at", { ascending: false })
        .limit(1)
        .maybeSingle();

    const completedProfileId = assignment?.profile_id || null;

    // ustaw DONE
    await supabaseAdmin
        .from("tasks")
        .update({ status: "done" })
        .eq("id", taskId);

    // zakończ assignment
    await supabaseAdmin
        .from("task_assignments")
        .update({ completed_at: now })
        .eq("task_id", taskId);

    // historia
    await supabaseAdmin.from("task_history").insert({
        task_id: taskId,
        user_id: user.id,
        profile_id: completedProfileId,
        action: "completed",
    });

    // powiadomienie creatorowi
    const { data: tCreator } = await supabaseAdmin
        .from("tasks")
        .select("created_by_profile")
        .eq("id", taskId)
        .maybeSingle();

    if (tCreator?.created_by_profile && tCreator.created_by_profile !== completedProfileId) {
        await supabaseAdmin.from("notifications").insert({
            recipient_profile_id: tCreator.created_by_profile,
            family_id: familyId,
            type: "chore_completed",
            title: "Task Completed",
            message: `Task was completed.`,
            task_id: taskId
        });
    }

    // ❗ dodajemy punkty wykonawcy
    if (completedProfileId) {

        // pobierz reward_points
        const { data: t } = await supabaseAdmin
            .from("tasks")
            .select("reward_points")
            .eq("id", taskId)
            .maybeSingle();

        if (t?.reward_points) {
            await supabaseAdmin.rpc("increment_points", {
                profile_id: completedProfileId,
                amount: t.reward_points
            });
        }
    }

    res.json({ message: "Completed" });
});



// SINGLE TASK HISTORY
app.get("/chores/:id/history", async (req, res) => {
    const taskId = Number(req.params.id);

    const { data } = await supabaseAdmin
        .from("task_history")
        .select("*")
        .eq("task_id", taskId)
        .order("created_at", { ascending: true });

    res.json({ history: data || [] });
});

// ========================================================================
// FULL HISTORY PAGE — poprawiona wersja
// ========================================================================
// FULL HISTORY PAGE
app.get("/chores/history", async (req, res) => {
    try {
        const { user, familyId } = await getUserAndFamily(req);
        if (!user) return res.status(401).json({ error: "No session" });
        if (!familyId) return res.json({ history: [] });

        await autoFailOverdueTasks(familyId);

        const { data: tasks } = await supabaseAdmin
            .from("tasks")
            .select("*")
            .eq("family_id", familyId)
            .in("status", ["done", "verified", "failed"])
            .order("due_date", { ascending: false });

        if (!tasks || tasks.length === 0) return res.json({ history: [] });

        const ids = tasks.map(t => t.id);

        // wszystkie assigny
        const { data: assigns } = await supabaseAdmin
            .from("task_assignments")
            .select("*")
            .in("task_id", ids);

        // profil rodziny
        const { data: members } = await supabaseAdmin
            .from("family_members")
            .select("*")
            .eq("family_id", familyId);

        const memberMap = new Map();
        members?.forEach(m => memberMap.set(m.id, m));

        // historia zdarzeń
        const { data: hist } = await supabaseAdmin
            .from("task_history")
            .select("*")
            .in("task_id", ids)
            .order("created_at", { ascending: true });

        const timelineMap = new Map();
        hist?.forEach(h => {
            if (!timelineMap.has(h.task_id)) timelineMap.set(h.task_id, []);
            timelineMap.get(h.task_id).push(h);
        });

        // ⭐⭐ OCENY — TO BYŁO BRAK
        const { data: ratings } = await supabaseAdmin
            .from("task_ratings")
            .select("*")
            .in("task_id", ids);

        // składanie danych
        const final = tasks.map(t => {
            const taskAssigns = assigns?.filter(a => a.task_id === t.id) || [];
            const finalAssignee = taskAssigns.at(-1);

            return {
                ...t,
                assignees: taskAssigns.map(a => ({
                    ...a,
                    member: a.profile_id ? memberMap.get(a.profile_id) : null,
                })),

                finalAssignee: finalAssignee?.profile_id
                    ? memberMap.get(finalAssignee.profile_id)
                    : null,

                timeline: timelineMap.get(t.id) || [],

                // ⭐ DODANE: WSZYSTKIE RATINGI TEGO ZADANIA
                ratings: ratings?.filter(r => r.task_id === t.id) || []
            };
        });

        res.json({ history: final });

    } catch (err) {
        console.error("GET /chores/history error:", err);
        res.status(500).json({ error: "Server error" });
    }
});



// wybór profilu (używane przez AppLayout)
app.post("/auth/select-profile", async (req, res) => {
    const { profileId } = req.body;

    const { data: profile } = await supabaseAdmin
        .from("family_members")
        .select("*")
        .eq("id", profileId)
        .maybeSingle();

    if (!profile) {
        return res.status(400).json({ error: "Profile not found" });
    }

    res.cookie("active_profile", profileId, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
    });

    res.json({ message: "Profile selected", profileId });
});

// lista profili do AppLayout
app.get("/profiles", async (req, res) => {
    const { user, familyId, members } = await getUserAndFamily(req);

    if (!user) return res.status(401).json({ profiles: [] });
    if (!familyId) return res.json({ profiles: [] });

    res.json({ profiles: members });
});


// ========================================================================
// NOTIFICATIONS — ENDPOINTS
// ========================================================================

// Pobierz powiadomienia aktywnego profilu
app.get("/notifications", async (req, res) => {
    const user = await getUserFromCookies(req);
    if (!user) return res.status(401).json({ error: "No session" });

    const active = await getActiveProfile(req);
    if (!active) return res.status(401).json({ error: "No active profile" });

    const { data } = await supabaseAdmin
        .from("notifications")
        .select("*")
        .eq("recipient_profile_id", active.id)
        .order("created_at", { ascending: false });

    res.json({ notifications: data || [] });
});

// Oznacz jedną jako przeczytaną
app.post("/notifications/read/:id", async (req, res) => {
    const id = Number(req.params.id);

    await supabaseAdmin
        .from("notifications")
        .update({ is_read: true })
        .eq("id", id);

    res.json({ ok: true });
});

// Oznacz wszystkie jako przeczytane
app.post("/notifications/read-all", async (req, res) => {
    const active = await getActiveProfile(req);
    if (!active) return res.status(401).json({ error: "No active profile" });

    await supabaseAdmin
        .from("notifications")
        .update({ is_read: true })
        .eq("recipient_profile_id", active.id);

    res.json({ ok: true });
});

// RATE TASK — allow only ONE rating per profile per task
app.post("/chores/:id/rate", async (req, res) => {
    const taskId = Number(req.params.id);
    const { rating, comment = "" } = req.body;

    if (!taskId || !rating)
        return res.status(400).json({ error: "Bad data" });

    const { user, familyId } = await getUserAndFamily(req);
    if (!user) return res.status(401).json({ error: "No session" });

    const activeProfile = await getActiveProfile(req);
    if (!activeProfile)
        return res.status(401).json({ error: "No active profile" });

    // 1️⃣ CHECK IF THIS PROFILE ALREADY RATED THIS TASK
    const { data: existing } = await supabaseAdmin
        .from("task_ratings")
        .select("id")
        .eq("task_id", taskId)
        .eq("rated_by_profile_id", activeProfile.id)
        .maybeSingle();

    if (existing) {
        return res.status(409).json({
            error: "Rating already submitted"
        });
    }

    // 2️⃣ INSERT NEW RATING
    const { error } = await supabaseAdmin
        .from("task_ratings")
        .insert({
            task_id: taskId,
            rated_by_profile_id: activeProfile.id,
            rating,
            comment,
        });

    if (error) {
        console.error("rating insert error", error);
        return res.status(500).json({ error: "Failed to rate" });
    }

    // 3️⃣ ADD POINTS
    const addPoints = Math.ceil(rating);
    await supabaseAdmin.rpc("increment_points", {
        profile_id: activeProfile.id,
        amount: addPoints
    });

    return res.json({ ok: true });
});


app.get("/profiles/:id/ratings", async (req, res) => {
    const profileId = Number(req.params.id);
    if (!profileId) return res.status(400).json({ error: "Bad profile id" });

    // zadania wykonane przez ten profil
    const { data: tasks } = await supabaseAdmin
        .from("tasks")
        .select("id, title, due_date, status")
        .in("status", ["done", "verified"]);

    if (!tasks) return res.json({ ratings: [] });

    const taskIds = tasks.map(t => t.id);

    const { data: ratings } = await supabaseAdmin
        .from("task_ratings")
        .select("*")
        .in("task_id", taskIds);

    res.json({
        tasks,
        ratings: ratings || []
    });
});


// =============== FINANCES API ===============
// --------------------------------------------
// GET /finances/overview
// --------------------------------------------
app.get("/finances/overview", async (req, res) => {
    const prof = await getActiveProfile(req);

    // Pobierz cele oszczędności
    const goals = await supabaseAdmin
        .from("savings_goals")
        .select("*")
        .eq("family_id", prof.family_id);

    // Pobierz budżet kategorii
    const budget = await supabaseAdmin
        .from("budget_categories")
        .select("*, categories(name, color, icon)")
        .eq("family_id", prof.family_id);

    // Pobierz wydatki
    const expenses = await supabaseAdmin
        .from("expenses")
        .select("*")
        .eq("family_id", prof.family_id);

    res.json({
        goals: goals.data || [],
        categories: budget.data || [],
        expenses: expenses.data || []
    });
});

// ================================================================
// GET /finances/transactions — FULL JOINED TRANSACTION LIST
// ================================================================
// --------------------------------------------
// GET /finances/transactions
// --------------------------------------------
app.get("/finances/transactions", async (req, res) => {
    const prof = await getActiveProfile(req);
    if (!prof) {
        return res.status(401).json({ error: "No active profile" });
    }

    const { data, error } = await supabaseAdmin
        .from("expenses")
        .select(`
            id,
            amount,
            date,
            description,
            title,
            created_at,
            profile:profile_id (
                id,
                name,
                avatar_color
            ),
            category:category_id (
                id,
                name,
                type
            ),
            participants:expense_participants (
                id,
                profile_id,
                member:profile_id (
                    id,
                    name,
                    avatar_color
                )
            )
        `)
        .eq("family_id", prof.family_id)
        .order("date", { ascending: false });

    if (error) {
        console.error("transactions error:", error);
        return res.status(500).json({ error: "Failed to load transactions" });
    }

    res.json({ transactions: data || [] });
});





// --------------------------------------------
// POST /finances/transactions
// --------------------------------------------
// --------------------------------------------
// POST /finances/transactions
// --------------------------------------------
app.post("/finances/transactions", async (req, res) => {
    const prof = await getActiveProfile(req);

    if (!prof) {
        return res.status(401).json({ error: "No active profile selected" });
    }

    const { amount, description, category_id, date, participants } = req.body;
    const finalTitle = description || "Expense";

    if (!category_id) {
        return res.status(400).json({ error: "Missing category_id" });
    }

    const { data: expense, error } = await supabaseAdmin
        .from("expenses")
        .insert([{
            amount,
            description,
            title: finalTitle,
            date,
            category_id,
            family_id: prof.family_id,
            profile_id: prof.id
        }])
        .select()
        .single();

    if (error) {
        console.error("expense insert error:", error);
        return res.status(500).json({ error: "Insert failed" });
    }

    // participants to tablica ID PROFILI (family_members.id)
    if (participants && participants.length > 0) {
        const rows = participants.map(pid => ({
            expense_id: expense.id,
            profile_id: pid
        }));

        const { error: epErr } = await supabaseAdmin
            .from("expense_participants")
            .insert(rows);

        if (epErr) {
            console.error("expense_participants insert error:", epErr);
            // nie przerywamy – sam wydatek już istnieje
        }
    }

    res.json({ success: true, expense });
});



// --------------------------------------------
// GET /finances/budget
// --------------------------------------------
app.get("/finances/budget", async (req, res) => {
    const prof = await getActiveProfile(req);

    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    // 1. Pobierz budżet
    const { data: budgetRow } = await supabaseAdmin
        .from("budgets")
        .select("*")
        .eq("family_id", prof.family_id)
        .eq("month", month)
        .eq("year", year)
        .maybeSingle();

    const totalLimit = budgetRow?.total_limit || 0;

    // 2. Suma wydatków tego miesiąca
    const { data: expenses } = await supabaseAdmin
        .from("expenses")
        .select("amount, date")
        .eq("family_id", prof.family_id);

    const totalSpent = expenses
        ?.filter(e => {
            const d = new Date(e.date);
            return d.getMonth() + 1 === month && d.getFullYear() === year;
        })
        .reduce((sum, e) => sum + Number(e.amount), 0) || 0;

    res.json({ limit: totalLimit, totalSpent });
});


// --------------------------------------------
// POST /finances/budget
// --------------------------------------------
app.post("/finances/budget", async (req, res) => {
    const prof = await getActiveProfile(req);
    const { total_limit } = req.body;

    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    const { data, error } = await supabaseAdmin
        .from("budgets")
        .upsert({
            family_id: prof.family_id,
            month,
            year,
            total_limit: Number(total_limit)
        })
        .select()
        .single();

    if (error) {
        console.error("budget update error:", error);
        return res.status(500).json({ error: "Insert failed" });
    }

    res.json({ success: true, budget: data });
});



// --------------------------------------------
// CREATE NEW SAVINGS GOAL
// --------------------------------------------
async function getActive(req) {
    const prof = await getActiveProfile(req);
    if (!prof) throw "No active profile";
    return prof;
}

// ========================================================================
// GET SAVINGS (personal / family)
// ========================================================================
// ========================================================================
// GET SAVINGS GOALS (personal or family)
// ========================================================================
app.get("/finances/savings", async (req, res) => {
    const prof = await getActive(req);
    const scope = req.query.scope || "personal";

    if (!prof) return res.status(401).json({ error: "No active profile" });

    // PERSONAL SAVINGS GOALS
    if (scope === "personal") {
        const { data, error } = await supabaseAdmin
            .from("savings_goals")
            .select("*")
            .eq("family_id", prof.family_id)
            .eq("profile_id", prof.id)
            .eq("is_completed", false);

        if (error) console.error(error);

        return res.json({ goals: data || [] });
    }

    // FAMILY SAVINGS GOALS
    if (scope === "family") {
        const { data, error } = await supabaseAdmin
            .from("savings_goals")
            .select("*")
            .eq("family_id", prof.family_id)
            .is("profile_id", null)
            .eq("is_completed", false);

        if (error) console.error(error);

        return res.json({ goals: data || [] });
    }

    return res.json({ goals: [] });
});

// ========================================================================
// GET COMPLETED SAVINGS GOALS (personal / family)
// ========================================================================
app.get("/finances/savings/completed", async (req, res) => {
    const prof = await getActive(req);
    const scope = req.query.scope || "personal";

    if (!prof) return res.status(401).json({ error: "No active profile" });

    if (scope === "personal") {
        const { data, error } = await supabaseAdmin
            .from("savings_goals")
            .select("*")
            .eq("family_id", prof.family_id)
            .eq("profile_id", prof.id)
            .eq("is_completed", true)
            .order("created_at", { ascending: false });

        if (error) console.error("completed personal goals error:", error);
        return res.json({ goals: data || [] });
    }

    if (scope === "family") {
        const { data, error } = await supabaseAdmin
            .from("savings_goals")
            .select("*")
            .eq("family_id", prof.family_id)
            .is("profile_id", null)
            .eq("is_completed", true)
            .order("created_at", { ascending: false });

        if (error) console.error("completed family goals error:", error);
        return res.json({ goals: data || [] });
    }

    return res.json({ goals: [] });
});


// ========================================================================
// CREATE NEW SAVINGS GOAL (personal or family)
// ========================================================================
app.post("/finances/savings/new", async (req, res) => {
    const prof = await getActive(req);
    const { name, target_amount, scope } = req.body;

    if (!prof) return res.status(401).json({ error: "No active profile" });

    if (!name || !target_amount)
        return res.status(400).json({ error: "Missing fields" });

    const isFamily = scope === "family";

    const { data, error } = await supabaseAdmin
        .from("savings_goals")
        .insert([
            {
                family_id: prof.family_id,
                profile_id: isFamily ? null : prof.id,
                name,
                target_amount,
                current_amount: 0,
                is_completed: false
            }
        ])
        .select()
        .single();

    if (error) {
        console.error("CREATE GOAL ERROR:", error);
        return res.status(500).json({ error: "Insert failed" });
    }

    res.json({ success: true, goal: data });
});


// ========================================================================
// ADD MONEY TO GOAL — WITH MAX LIMIT CHECK + AUTO COMPLETE
// ========================================================================
app.post("/finances/savings/add", async (req, res) => {
    try {
        const prof = await getActive(req);
        const { goal_id, amount } = req.body;

        if (!prof) return res.status(401).json({ error: "No active profile" });

        if (!goal_id || amount === undefined)
            return res.status(400).json({ error: "Missing goal_id or amount" });

        const numericAmount = Number(amount);
        if (Number.isNaN(numericAmount) || numericAmount <= 0)
            return res.status(400).json({ error: "Bad amount" });

        // 1. Pobierz goal
        const { data: goal, error: goalErr } = await supabaseAdmin
            .from("savings_goals")
            .select("*")
            .eq("id", goal_id)
            .maybeSingle();

        if (goalErr || !goal)
            return res.status(404).json({ error: "Goal not found" });

        if (goal.is_completed)
            return res.status(400).json({ error: "Goal already completed" });

        const maxAddable = goal.target_amount - goal.current_amount;
        const safeAmount = Math.min(numericAmount, maxAddable);

        // 2. Insert do goal_transactions
        const { data: inserted, error: insertErr } = await supabaseAdmin
            .from("goal_transactions")
            .insert({
                goal_id,
                amount: safeAmount,
                family_id: prof.family_id,
                profile_id: prof.id,
                user_id: prof.user_id || null,
                source: "manual",
            })
            .select()
            .single();

        if (insertErr) {
            console.error("goal_transactions insert error:", insertErr);
            return res.status(500).json({ error: "Transaction insert failed" });
        }

        // 3. Update current_amount
        const { error: rpcErr } = await supabaseAdmin.rpc(
            "increment_savings_goal",
            {
                goal_id_in: goal_id,
                amount_in: safeAmount,
            }
        );

        if (rpcErr) {
            console.error("increment_savings_goal RPC error:", rpcErr);
            return res.status(500).json({ error: "Goal update failed" });
        }

        // 4. Auto finish goal if reached target
        if (goal.current_amount + safeAmount >= goal.target_amount) {
            await supabaseAdmin
                .from("savings_goals")
                .update({ is_completed: true })
                .eq("id", goal_id);
        }

        res.json({
            success: true,
            added: safeAmount,
            completed: goal.current_amount + safeAmount >= goal.target_amount,
            transaction: inserted
        });

    } catch (e) {
        console.error("POST /finances/savings/add error:", e);
        res.status(500).json({ error: "Server error" });
    }
});

// ========================================================================
// GET CATEGORY LIST
// ========================================================================
app.get("/finances/categories", async (req, res) => {
    const prof = await getActive(req);

    // Ensure defaults exist
    await supabaseAdmin.rpc("create_default_categories", {
        family_id: prof.family_id
    });

    const { data, error } = await supabaseAdmin
        .from("categories")
        .select("*")
        .eq("family_id", prof.family_id)
        .order("id", { ascending: true });

    res.json({ categories: data });
});



// ========================================================================
// ADD CATEGORY
// ========================================================================
app.post("/finances/categories", async (req, res) => {
    const prof = await getActive(req);
    const { name, type } = req.body;

    if (!prof) return res.status(401).json({ error: "No active profile" });
    if (!name) return res.status(400).json({ error: "Name required" });

    const { data, error } = await supabaseAdmin
        .from("categories")
        .insert({
            family_id: prof.family_id,
            name,
            type: type || "custom"
        })
        .select()
        .single();

    if (error) {
        console.error("ADD category error:", error);
        return res.status(500).json({ error: "Insert failed" });
    }

    res.json({ success: true, category: data });
});


// ========================================================================
// GET CATEGORY SUMMARY
// ========================================================================
app.get("/finances/categories/summary", async (req, res) => {
    const prof = await getActiveProfile(req);

    // pobierz kategorie rodziny
    const { data: categories } = await supabaseAdmin
        .from("categories")
        .select("id, name")
        .eq("family_id", prof.family_id);

    // wydatki
    const { data: spent } = await supabaseAdmin
        .from("expenses")
        .select("category_id, amount")
        .eq("family_id", prof.family_id);

    const spentMap = {};
    spent?.forEach(e => {
        spentMap[e.category_id] =
            (spentMap[e.category_id] || 0) + Number(e.amount);
    });

    // LIMITY z tabeli budget_categories (bez family_id!)
    const { data: limits } = await supabaseAdmin
        .from("budget_categories")
        .select("category_id, limit_amount, budget_id");

    const limitMap = {};
    limits?.forEach(b => {
        limitMap[b.category_id] = Number(b.limit_amount);
    });

    const summary = categories.map(cat => ({
        category_id: cat.id,
        name: cat.name,
        total_spent: spentMap[cat.id] || 0,
        limit_amount: limitMap[cat.id] || 0
    }));

    res.json({ summary });
});




// -------------------------------------------------------
// GET /finances/reports
// -------------------------------------------------------
app.get("/finances/reports", async (req, res) => {
    const prof = await getActiveProfile(req);
    if (!prof) return res.status(401).json({ error: "No active profile" });

    const familyId = prof.family_id;

    // ------------------------------
    // 1. SUMA wg kategorii
    // ------------------------------
    const { data: categoryTotals } = await supabaseAdmin
        .from("expenses")
        .select(`
            amount,
            category:category_id ( id, name )
        `)
        .eq("family_id", familyId);

    const categoryAgg = {};
    (categoryTotals || []).forEach(e => {
        const name = e.category?.name || "Other";
        categoryAgg[name] = (categoryAgg[name] || 0) + Number(e.amount);
    });

    const categoryChart = Object.entries(categoryAgg).map(([name, value]) => ({
        name,
        value
    }));

    // ------------------------------
    // 2. SUMA wg profilu
    // ------------------------------
    const { data: userTotals } = await supabaseAdmin
        .from("expenses")
        .select(`
            amount,
            profile:profile_id ( id, name )
        `)
        .eq("family_id", familyId);

    const userAgg = {};
    (userTotals || []).forEach(e => {
        const u = e.profile?.name || "Unknown";
        userAgg[u] = (userAgg[u] || 0) + Number(e.amount);
    });

    const userChart = Object.entries(userAgg).map(([name, value]) => ({
        name,
        value
    }));

    // ------------------------------
    // 3. Ostatnie 30 dni – wydatki dzienne
    // ------------------------------
    const since = new Date();
    since.setDate(since.getDate() - 30);

    const { data: daily } = await supabaseAdmin
        .from("expenses")
        .select(`amount, date`)
        .eq("family_id", familyId)
        .gte("date", since.toISOString().split("T")[0])
        .order("date", { ascending: true });

    const dayAgg = {};
    (daily || []).forEach(e => {
        const d = e.date;
        dayAgg[d] = (dayAgg[d] || 0) + Number(e.amount);
    });

    const dailyChart = Object.entries(dayAgg).map(([date, value]) => ({
        date,
        value
    }));

    // ------------------------------
    // 4. Top 5 największych wydatków
    // ------------------------------
    const { data: top5 } = await supabaseAdmin
        .from("expenses")
        .select(`
            id, title, amount, date,
            profile:profile_id(name),
            category:category_id(name)
        `)
        .eq("family_id", familyId)
        .order("amount", { ascending: false })
        .limit(5);

    res.json({
        categoryChart,
        userChart,
        dailyChart,
        top5: top5 || []
    });
});

app.get("/finances/budget/month", async (req, res) => {
    const prof = await getActiveProfile(req);
    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    // Pobierz budżet rodziny
    const { data: budget } = await supabaseAdmin
        .from("budgets")
        .select("*")
        .eq("family_id", prof.family_id)
        .eq("month", month)
        .eq("year", year)
        .maybeSingle();

    // Jeśli brak – total_limit = 0
    const limit = budget?.total_limit || 0;

    // Suma wydatków z tego miesiąca
    const { data: expenses } = await supabaseAdmin
        .from("expenses")
        .select("amount, date")
        .eq("family_id", prof.family_id);

    const totalSpent = expenses
        ?.filter(e => new Date(e.date).getMonth() + 1 === month)
        .reduce((a, c) => a + Number(c.amount), 0) || 0;

    res.json({ limit, totalSpent });
});

app.post("/finances/budget/month", async (req, res) => {
    const prof = await getActiveProfile(req);
    const { total_limit } = req.body;

    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    const { data, error } = await supabaseAdmin
        .from("budgets")
        .upsert(
            {
                family_id: prof.family_id,
                month,
                year,
                total_limit
            },
            {
                onConflict: "family_id,month,year"
            }
        )
        .select()
        .single();

    if (error) {
        console.error("MONTHLY BUDGET UPSERT ERROR:", error);
        return res.status(500).json({ error });
    }

    res.json({ success: true, budget: data });
});


// --------------------------------------------
// POST /finances/budget/category
// --------------------------------------------
app.post("/finances/budget/category", async (req, res) => {
    const prof = await getActiveProfile(req);
    const { category_id, limit_amount } = req.body;

    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    // Pobierz budżet miesiąca
    const { data: budget } = await supabaseAdmin
        .from("budgets")
        .select("*")
        .eq("family_id", prof.family_id)
        .eq("month", month)
        .eq("year", year)
        .single();

    if (!budget) {
        return res.status(400).json({ error: "Monthly budget not found" });
    }

    const { data, error } = await supabaseAdmin
        .from("budget_categories")
        .upsert(
            {
                budget_id: budget.id,
                category_id,
                limit_amount
            },
            {
                onConflict: "budget_id,category_id"
            }
        )
        .select()
        .single();

    if (error) {
        console.error("CATEGORY LIMIT UPSERT ERROR:", error);
        return res.status(500).json({ error: error.message });
    }

    res.json({ success: true, categoryLimit: data });
});






// ========================================================================
// START SERVER
// ========================================================================
app.listen(PORT, () => {
    console.log(`✅ Backend running on http://localhost:${PORT}`);
});
