// src/pages/Chores/ChoresListView.jsx
import React, { useEffect, useState } from "react";
import { useLocation, useOutletContext } from "react-router-dom";
import "../../styles/Chores.css";

import { me } from "../../api/auth.js";
import {
    getChores,
    completeChoreRequest,
    getChoreHistory,
    takeChoreRequest,
    getChoreHistoryList
} from "../../api/chores.js";

import NewChoreModal from "./NewChoreModal.jsx";
import LeaderboardPanel from "../../components/LeaderboardPanel.jsx";

export default function ChoresListView() {
    const location = useLocation();
    const { activeProfile } = useOutletContext();

    const [chores, setChores] = useState([]);
    const [leaderboard, setLeaderboard] = useState([]);

    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [expandedTaskId, setExpandedTaskId] = useState(null);
    const [historyTaskId, setHistoryTaskId] = useState(null);
    const [history, setHistory] = useState([]);
    const [historyLoading, setHistoryLoading] = useState(false);

    let mode = "all";
    if (location.pathname.endsWith("/my")) mode = "my";
    else if (location.pathname.endsWith("/assigned")) mode = "assigned";
    else if (location.pathname.endsWith("/completed")) mode = "completed";

    useEffect(() => {
        async function load() {
            try {
                setLoading(true);

                await me();

                if (mode === "completed") {
                    const histRes = await getChoreHistoryList();
                    setChores(histRes.data.history || []);
                } else {
                    const choresRes = await getChores();
                    setChores(choresRes.data.chores || []);
                    setLeaderboard(choresRes.data.leaderboard || []);
                }
            } finally {
                setLoading(false);
            }
        }
        load();
    }, [location.pathname]);

    useEffect(() => {
        const timer = setInterval(() => refreshChores(), 10000);
        return () => clearInterval(timer);
    }, [mode]);

    async function refreshChores() {
        if (mode === "completed") {
            const histRes = await getChoreHistoryList();
            setChores(histRes.data.history || []);
        } else {
            const res = await getChores();
            setChores(res.data.chores || []);
            setLeaderboard(res.data.leaderboard || []);
        }
    }

    async function handleMarkDone(id) {
        await completeChoreRequest(id);
        await refreshChores();
    }

    async function handleTakeTask(id) {
        await takeChoreRequest(id);
        await refreshChores();
    }

    async function loadHistory(taskId) {
        setHistoryTaskId(taskId);
        setHistoryLoading(true);
        const res = await getChoreHistory(taskId);
        setHistory(res.data.history || []);
        setHistoryLoading(false);
    }

    const filtered = chores.filter((c) => {
        if (mode === "completed") {
            return (
                (c.status === "done" || c.status === "verified") &&
                (c.timeline || []).some(ev => ev.action === "completed" && ev.profile_id === activeProfile?.id)
            );
        }

        if (mode === "my") {
            return (c.assignees || []).some(a => a.member?.id === activeProfile?.id);
        }

        if (mode === "assigned") {
            return c.created_by_profile === activeProfile?.id;
        }

        return true;
    });

    function formatDateTime(d) {
        if (!d) return "—";
        const t = new Date(d);
        return (
            t.toLocaleDateString() +
            " " +
            t.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }).replace(":", ".")
        );
    }

    function titleByMode() {
        if (mode === "my") return "My Chores";
        if (mode === "assigned") return "Assigned by Me";
        if (mode === "completed") return "Completed Chores";
        return "Household Chores";
    }

    return (
        <div className="ch-content">

            <div className="ch-header-row">
                <div>
                    <h1 className="ch-heading">{titleByMode()}</h1>
                    <p className="ch-sub">Create tasks, track progress.</p>
                </div>

                <button className="ch-new-chore-btn" onClick={() => setShowModal(true)}>
                    + New Chore
                </button>
            </div>

            <div className="ch-table">
                <div className="ch-table-header">
                    <span>Chore</span>
                    <span>Assigned To</span>
                    <span>Due Date</span>
                    <span>Status</span>
                    <span></span>
                </div>

                {filtered.map((t) => (
                    <React.Fragment key={t.id}>

                        <div
                            className="ch-table-row ch-table-row-clickable"
                            onClick={(e) => {
                                if (e.target.closest(".ch-row-actions")) return;
                                setExpandedTaskId(prev => prev === t.id ? null : t.id);
                            }}
                        >
                            <span>{t.title}</span>
                            <span>{t.assignees?.[0]?.member?.name || "Unassigned"}</span>
                            <span>{formatDateTime(t.due_date)}</span>
                            <span className={"ch-status " + (t.status === "done" ? "completed" : "pending")}>
                                {t.status.toUpperCase()}
                            </span>

                            <span className="ch-row-actions">
                                {!(t.status === "done") && t.status === "unassigned" && (
                                    <button className="ch-row-btn" onClick={() => handleTakeTask(t.id)}>
                                        Take task
                                    </button>
                                )}

                                {!(t.status === "done") && t.status !== "unassigned" && (
                                    <button className="ch-row-btn" onClick={() => handleMarkDone(t.id)}>
                                        Mark done
                                    </button>
                                )}
                            </span>
                        </div>

                        {expandedTaskId === t.id && (
                            <div className="ch-details-row">
                                <div className="ch-details-box">

                                    <h3 className="ch-details-title">Task details</h3>

                                    <div className="ch-details-line">
                                        <div className="ch-details-label">Description:</div>
                                        <div className="ch-details-value">{t.description || "—"}</div>
                                    </div>

                                    <div className="ch-details-line">
                                        <div className="ch-details-label">Due:</div>
                                        <div className="ch-details-value">{formatDateTime(t.due_date)}</div>
                                    </div>

                                </div>
                            </div>
                        )}

                    </React.Fragment>
                ))}
            </div>

            {showModal && (
                <NewChoreModal
                    onClose={() => setShowModal(false)}
                    onCreated={async () => {
                        await refreshChores();
                        setShowModal(false);
                    }}
                />
            )}

            <LeaderboardPanel leaderboard={leaderboard} />
        </div>
    );
}
