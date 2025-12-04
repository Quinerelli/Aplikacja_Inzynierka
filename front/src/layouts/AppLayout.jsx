// src/layouts/AppLayout.jsx
import React, { useEffect, useState } from "react";
import { Outlet, useNavigate, NavLink } from "react-router-dom";
import { me, logout } from "../api/auth.js";
import { api } from "../api/auth.js";
import "../styles/Layout.css";

export default function AppLayout() {
    const nav = useNavigate();

    const [userEmail, setUserEmail] = useState("");
    const [profiles, setProfiles] = useState([]);
    const [activeProfile, setActiveProfile] = useState(null);

    const [loading, setLoading] = useState(true);
    const [showProfileChooser, setShowProfileChooser] = useState(false);
    const [profileMenuOpen, setProfileMenuOpen] = useState(false);

    // 🔔 NOTIFICATIONS
    const [notifOpen, setNotifOpen] = useState(false);
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);

    // ---- LOAD AFTER LOGIN ----
    useEffect(() => {
        async function init() {
            try {
                setLoading(true);

                // 1️⃣ verify session
                const resMe = await me();
                if (!resMe.data.user) {
                    nav("/login");
                    return;
                }

                setUserEmail(resMe.data.user.email || "");

                // 2️⃣ load profiles
                let prof = [];
                for (let attempt = 0; attempt < 3; attempt++) {
                    const r = await api.get("/profiles");
                    prof = r.data.profiles || [];
                    if (prof.length > 0) break;
                    await new Promise((res) => setTimeout(res, 150));
                }

                setProfiles(prof);

                // 3️⃣ choose active profile
                const saved = localStorage.getItem("fh_active_profile_id");
                const found = prof.find((p) => String(p.id) === saved);

                if (found) {
                    setActiveProfile(found);
                    setShowProfileChooser(false);
                } else {
                    setShowProfileChooser(true);
                }

            } catch (err) {
                console.error("AppLayout init failed:", err);
                nav("/login");
            } finally {
                setLoading(false);
            }
        }

        init();
    }, [nav]);

    // ------------------------------------------------------
    // 🔔 LOAD NOTIFICATIONS (auto-refresh on profile change)
    // ------------------------------------------------------
    useEffect(() => {
        if (!activeProfile) return;
        loadNotifications();
    }, [activeProfile]);

    async function loadNotifications() {
        try {
            const r = await api.get("/notifications");
            const list = r.data.notifications || [];
            setNotifications(list);
            setUnreadCount(list.filter((n) => !n.is_read).length);
        } catch (err) {
            console.error("load notifications error:", err);
        }
    }

    async function markRead(id) {
        try {
            await api.post(`/notifications/read/${id}`);
            await loadNotifications();
        } catch (err) {
            console.error("mark read error:", err);
        }
    }

    async function markAllRead() {
        try {
            await api.post(`/notifications/read-all`);
            await loadNotifications();
        } catch (err) {
            console.error("mark all read error:", err);
        }
    }

    // ---- LOGOUT ----
    async function handleLogout() {
        try {
            await logout();
        } finally {
            localStorage.removeItem("fh_active_profile_id");
            nav("/login");
        }
    }

    // ---- PROFILE SELECT ----
    async function handleSelectProfile(profile) {
        try {
            await api.post("/auth/select-profile", { profileId: profile.id });

            setActiveProfile(profile);
            localStorage.setItem("fh_active_profile_id", profile.id);

            setShowProfileChooser(false);
            setProfileMenuOpen(false);

            // reload notifications for new profile
            loadNotifications();

        } catch (err) {
            console.error("select profile error", err);
        }
    }

    // ---- Avatar helpers ----
    function avatarLetter(p) {
        if (p?.name) return p.name[0].toUpperCase();
        if (userEmail) return userEmail[0].toUpperCase();
        return "U";
    }

    function avatarColor(p) {
        return p?.avatar_color || "#FFB36A";
    }

    // =========================
    //         RENDER
    // =========================
    return (
        <div className="app-layout">
            <header className="app-header">

                <div className="app-header-left">
                    <div className="app-logo-icon" />
                    <span className="app-logo-text">FamilyHub</span>

                    <nav className="app-nav">
                        <NavLink to="/dashboard" className="app-nav-link">Dashboard</NavLink>
                        <NavLink to="/chores" className="app-nav-link">Chores</NavLink>
                        <NavLink to="/finances" className="app-nav-link">Finances</NavLink>
                        <NavLink to="/calendar" className="app-nav-link">Calendar</NavLink>
                    </nav>
                </div>

                <div className="app-header-right">
                    <span className="app-user-email">{userEmail}</span>

                    {/* 🔔 NOTIFICATIONS BUTTON */}
                    <div className="notif-wrapper">
                        <button
                            className="notif-button"
                            onClick={() => setNotifOpen((o) => !o)}
                        >
                            🔔
                            {unreadCount > 0 && (
                                <span className="notif-badge">{unreadCount}</span>
                            )}
                        </button>

                        {notifOpen && (
                            <div className="notif-dropdown">
                                <div className="notif-header">
                                    <span>Notifications</span>
                                    {unreadCount > 0 && (
                                        <button className="notif-markall" onClick={markAllRead}>
                                            Mark all as read
                                        </button>
                                    )}
                                </div>

                                <div className="notif-list">
                                    {notifications.length === 0 ? (
                                        <div className="notif-empty">No notifications</div>
                                    ) : (
                                        notifications.map((n) => (
                                            <div
                                                key={n.id}
                                                className={
                                                    "notif-item " + (!n.is_read ? "unread" : "")
                                                }
                                                onClick={() => markRead(n.id)}
                                            >
                                                <div className="notif-title">{n.title}</div>
                                                <div className="notif-msg">{n.message}</div>
                                                <div className="notif-time">
                                                    {new Date(n.created_at).toLocaleString()}
                                                </div>

                                                {n.task_id && (
                                                    <NavLink
                                                        to={`/chores`}
                                                        className="notif-link"
                                                    >
                                                        View task
                                                    </NavLink>
                                                )}
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* ACTIVE PROFILE */}
                    {activeProfile ? (
                        <div className="app-profile-wrapper">
                            <button
                                type="button"
                                className="app-profile-button"
                                onClick={() => setProfileMenuOpen((o) => !o)}
                            >
                                <div
                                    className="app-profile-avatar"
                                    style={{ backgroundColor: avatarColor(activeProfile) }}
                                >
                                    {avatarLetter(activeProfile)}
                                </div>
                                <div className="app-profile-texts">
                                    <div className="app-profile-name">{activeProfile.name}</div>
                                    <div className="app-profile-role">
                                        {activeProfile.role === "parent" ? "Parent" : "Child"}
                                    </div>
                                </div>
                            </button>

                            {profileMenuOpen && (
                                <div className="app-profile-menu">
                                    {profiles.map((p) => (
                                        <button
                                            key={p.id}
                                            className={
                                                "app-profile-menu-item" +
                                                (activeProfile?.id === p.id ? " is-active" : "")
                                            }
                                            onClick={() => handleSelectProfile(p)}
                                        >
                                            <div
                                                className="app-profile-menu-avatar"
                                                style={{ backgroundColor: avatarColor(p) }}
                                            >
                                                {avatarLetter(p)}
                                            </div>
                                            <div className="app-profile-menu-name">{p.name}</div>
                                        </button>
                                    ))}

                                    <div className="app-profile-menu-separator" />

                                    <button
                                        className="app-profile-menu-item logout-item"
                                        onClick={handleLogout}
                                    >
                                        Logout
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="app-user-avatar">{avatarLetter()}</div>
                    )}

                    <button className="app-logout-btn" onClick={handleLogout}>
                        Logout
                    </button>
                </div>
            </header>

            <main className="app-main">
                <Outlet
                    context={{
                        activeProfile,
                        profiles,
                        userEmail,
                    }}
                />
            </main>

            {/* FULLSCREEN PROFILE SELECTOR */}
            {!loading && showProfileChooser && profiles.length > 0 && (
                <div className="profile-chooser-backdrop">
                    <div className="profile-chooser-card">
                        <h1 className="profile-chooser-title">Who is using FamilyHub?</h1>
                        <p className="profile-chooser-sub">Choose your profile</p>

                        <div className="profile-chooser-grid">
                            {profiles.map((p) => (
                                <button
                                    key={p.id}
                                    className="profile-chooser-item"
                                    onClick={() => handleSelectProfile(p)}
                                >
                                    <div
                                        className="profile-chooser-avatar"
                                        style={{ backgroundColor: avatarColor(p) }}
                                    >
                                        {avatarLetter(p)}
                                    </div>
                                    <div className="profile-chooser-name">{p.name}</div>
                                    <div className="profile-chooser-role">
                                        {p.role === "parent" ? "Parent" : "Child"}
                                    </div>
                                </button>
                            ))}
                        </div>

                        <button
                            className="profile-chooser-logout"
                            onClick={handleLogout}
                        >
                            Logout
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
