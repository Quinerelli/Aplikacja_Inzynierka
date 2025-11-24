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
    if (!user) return { user: null, familyId: null };

    const { data: member } = await supabaseAdmin
        .from("family_members")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

    if (!member) return { user, familyId: null };
    return { user, familyId: member.family_id, member };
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
// AUTH: LOGIN
// ----------------------------------
app.post("/auth/login", async (req, res) => {
    const { email, password } = req.body;

    const { data, error } = await supabaseAdmin.auth.signInWithPassword({
        email,
        password,
    });

    if (error) return res.status(401).json({ error: error.message });

    const { access_token, refresh_token, user } = data.session;

    const safeUser = await ensureUserRow(user);
    if (!safeUser) {
        return res.status(500).json({ error: "User row creation failed" });
    }

    res.cookie(COOKIE_NAME_ACCESS, access_token, accessCookie);
    res.cookie(COOKIE_NAME_REFRESH, refresh_token, refreshCookie);

    res.json({
        message: "Logged in",
        user: { id: user.id, email: user.email },
    });
});

// ----------------------------------
// AUTH: ME
// ----------------------------------
app.get("/auth/me", async (req, res) => {
    const user = await getUserFromCookies(req);
    if (!user) return res.status(401).json({ error: "No session" });

    await ensureUserRow(user);

    res.json({ user: { id: user.id, email: user.email } });
});

// ----------------------------------
// AUTH: LOGOUT
// ----------------------------------
app.post("/auth/logout", async (req, res) => {
    res.clearCookie(COOKIE_NAME_ACCESS, accessCookie);
    res.clearCookie(COOKIE_NAME_REFRESH, refreshCookie);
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

    const { data } = await supabaseAdmin
        .from("family_members")
        .select("family_id, role, families(name)")
        .eq("user_id", user.id);

    res.json({ families: data || [] });
});

app.get("/families/me/members", async (req, res) => {
    const { user, familyId } = await getUserAndFamily(req);
    if (!user) return res.status(401).json({ error: "No session" });
    if (!familyId) return res.json({ members: [] });

    const { data } = await supabaseAdmin
        .from("family_members")
        .select("id, name, role, avatar_color, user_id")
        .eq("family_id", familyId);

    res.json({ members: data || [] });
});

// ========================================================================
// AUTO FAIL OVERDUE TASKS
// ========================================================================
async function autoFailOverdueTasks(familyId) {
    const nowIso = new Date().toISOString();

    const { data: overdue } = await supabaseAdmin
        .from("tasks")
        .select("id")
        .eq("family_id", familyId)
        .in("status", ["unassigned", "assigned"])
        .lt("due_date", nowIso);

    if (!overdue || overdue.length === 0) return;

    const ids = overdue.map((t) => t.id);

    await supabaseAdmin.from("tasks").update({ status: "failed" }).in("id", ids);

    const events = ids.map((x) => ({
        task_id: x,
        user_id: null,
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

    const { data: tasks } = await supabaseAdmin
        .from("tasks")
        .select("*")
        .eq("family_id", familyId)
        .in("status", ["unassigned", "assigned", "in_progress"])
        .order("due_date", { ascending: true });

    if (!tasks.length) return res.json({ chores: [] });

    const ids = tasks.map((t) => t.id);

    const { data: assigns } = await supabaseAdmin
        .from("task_assignments")
        .select("*")
        .in("task_id", ids);

    const { data: members } = await supabaseAdmin
        .from("family_members")
        .select("*")
        .eq("family_id", familyId);

    const memberMap = new Map();
    members.forEach((m) => m.user_id && memberMap.set(m.user_id, m));

    const output = tasks.map((t) => {
        const ass = assigns.filter((a) => a.task_id === t.id);

        return {
            ...t,
            assignees: ass.map((row) => ({
                ...row,
                member: memberMap.get(row.user_id) || null,
            })),
        };
    });

    res.json({ chores: output });
});

// CREATE TASK
app.post("/chores", async (req, res) => {
    const { user, familyId } = await getUserAndFamily(req);
    if (!user) return res.status(401).json({ error: "No session" });
    if (!familyId) return res.status(400).json({ error: "No family" });

    const { title, description, due_date, assignee_member_id } = req.body;
    if (!title) return res.status(400).json({ error: "Title required" });

    let status = assignee_member_id ? "assigned" : "unassigned";

    const { data: task, error } = await supabaseAdmin
        .from("tasks")
        .insert({
            family_id: familyId,
            created_by: user.id,
            title,
            description,
            due_date,
            status,
        })
        .select("*")
        .single();

    if (error) {
        console.error("CREATE TASK ERROR:", error);
        return res.status(500).json({ error: error.message });
    }

    if (assignee_member_id) {
        const { data: mem } = await supabaseAdmin
            .from("family_members")
            .select("*")
            .eq("id", assignee_member_id)
            .maybeSingle();

        if (mem?.user_id) {
            await supabaseAdmin.from("task_assignments").insert({
                task_id: task.id,
                user_id: mem.user_id,
                assigned_at: new Date().toISOString(),
            });
        }
    }

    await supabaseAdmin.from("task_history").insert({
        task_id: task.id,
        user_id: user.id,
        action: "created",
    });

    res.json({ message: "Task created", task });
});

// TAKE TASK
app.post("/chores/:id/take", async (req, res) => {
    const { user } = await getUserAndFamily(req);
    if (!user) return res.status(401).json({ error: "No session" });

    const taskId = Number(req.params.id);

    await supabaseAdmin.from("task_assignments").insert({
        task_id: taskId,
        user_id: user.id,
        assigned_at: new Date().toISOString(),
    });

    await supabaseAdmin.from("tasks").update({ status: "assigned" }).eq("id", taskId);

    await supabaseAdmin.from("task_history").insert({
        task_id: taskId,
        user_id: user.id,
        action: "taken",
    });

    res.json({ ok: true });
});

// COMPLETE TASK
app.post("/chores/:id/complete", async (req, res) => {
    const { user } = await getUserAndFamily(req);
    if (!user) return res.status(401).json({ error: "No session" });

    const taskId = Number(req.params.id);
    const now = new Date().toISOString();

    await supabaseAdmin.from("tasks").update({ status: "done" }).eq("id", taskId);

    await supabaseAdmin
        .from("task_assignments")
        .update({ completed_at: now })
        .eq("task_id", taskId);

    await supabaseAdmin.from("task_history").insert({
        task_id: taskId,
        user_id: user.id,
        action: "completed",
    });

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

        if (!tasks.length) return res.json({ history: [] });

        const ids = tasks.map((t) => t.id);

        const { data: assigns } = await supabaseAdmin
            .from("task_assignments")
            .select("*")
            .in("task_id", ids);

        const { data: members } = await supabaseAdmin
            .from("family_members")
            .select("*")
            .eq("family_id", familyId);

        const nameMap = new Map();
        members.forEach((m) => m.user_id && nameMap.set(m.user_id, m));

        const { data: hist } = await supabaseAdmin
            .from("task_history")
            .select("*")
            .in("task_id", ids)
            .order("created_at", { ascending: true });

        const timelineMap = new Map();
        hist.forEach((h) => {
            if (!timelineMap.has(h.task_id)) timelineMap.set(h.task_id, []);
            timelineMap.get(h.task_id).push(h);
        });

        const final = tasks.map((t) => {
            const lastAssign = assigns.find((a) => a.task_id === t.id);
            return {
                ...t,
                finalAssignee: lastAssign?.user_id
                    ? nameMap.get(lastAssign.user_id)
                    : null,
                assignees: assigns
                    .filter((a) => a.task_id === t.id)
                    .map((a) => ({
                        ...a,
                        member: nameMap.get(a.user_id) || null,
                    })),
                timeline: timelineMap.get(t.id) || [],
            };
        });

        res.json({ history: final });
    } catch (err) {
        console.error("GET /chores/history error:", err);
        res.status(500).json({ error: "Server error" });
    }
});

app.post("/auth/select-profile", async (req, res) => {
    const { profileId } = req.body;

    // sprawdź czy profil istnieje
    const { data: profile, error } = await supabaseAdmin
        .from("family_members")
        .select("*")
        .eq("id", profileId)
        .maybeSingle();

    if (!profile) {
        return res.status(400).json({ error: "Profile not found" });
    }

    // zapisujemy cookie z profilem
    res.cookie("active_profile", profileId, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
    });

    res.json({ message: "Profile selected", profileId });
});


// ========================================================================
// START SERVER
// ========================================================================
app.listen(PORT, () => {
    console.log(`✅ Backend running on http://localhost:${PORT}`);
});
