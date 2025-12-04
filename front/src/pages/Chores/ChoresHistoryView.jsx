// src/pages/Chores/ChoresHistoryView.jsx
import React, { useEffect, useState } from "react";
import "../../styles/Chores.css";
import { me } from "../../api/auth.js";
import { getChoreHistoryList, getChoreHistory, rateChore } from "../../api/chores.js";
import { useOutletContext } from "react-router-dom";
import RatingStars from "../../components/RatingStars.jsx";

export default function ChoresHistoryView() {
    const { activeProfile } = useOutletContext();

    const [tasks, setTasks] = useState([]);
    const [loading, setLoading] = useState(true);

    const [expandedId, setExpandedId] = useState(null);
    const [history, setHistory] = useState([]);
    const [historyLoading, setHistoryLoading] = useState(false);

    // ------------------------------
    // MAIN LOAD
    // ------------------------------
    useEffect(() => {
        async function load() {
            try {
                setLoading(true);
                await me();
                await refresh();
            } catch (err) {
                console.error("history load error", err);
            } finally {
                setLoading(false);
            }
        }
        load();
    }, []);

    // ------------------------------
    // REFRESH DATA (after rating)
    // ------------------------------
    async function refresh() {
        const res = await getChoreHistoryList();
        setTasks(res.data.history || []);
    }

    // ------------------------------
    // EXPAND DETAILS
    // ------------------------------
    async function expand(taskId) {
        if (expandedId === taskId) {
            setExpandedId(null);
            return;
        }
        try {
            setExpandedId(taskId);
            setHistoryLoading(true);

            const res = await getChoreHistory(taskId);
            setHistory(res.data.history || []);
        } catch (err) {
            console.error("load details error", err);
        } finally {
            setHistoryLoading(false);
        }
    }

    // ------------------------------
    // RATE TASK
    // ------------------------------
    async function handleRate(taskId, stars) {
        try {
            await rateChore(taskId, { rating: stars });

            // 🔥 odśwież dane Z BAZY, żeby rating się pokazał
            await refresh();
        } catch (err) {
            console.error("rate error", err);
        }
    }

    // ------------------------------
    // FORMAT DATE
    // ------------------------------
    function format(d) {
        if (!d) return "—";
        const t = new Date(d);
        return (
            t.toLocaleDateString() +
            " " +
            t.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }).replace(":", ".")
        );
    }

    // ------------------------------
    // WEEKLY RATING (mon-sun)
    // ------------------------------
    function getMonday() {
        const d = new Date();
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1);
        return new Date(d.setDate(diff));
    }

    const monday = getMonday();

    const weeklyRatings = tasks
        .flatMap((t) => t.ratings || [])
        .filter((r) => r.rated_by_profile_id === activeProfile?.id)
        .filter((r) => new Date(r.created_at) >= monday);

    const weeklySum = weeklyRatings.reduce((a, r) => a + r.rating, 0);
    const weeklyMax = weeklyRatings.length * 5;
    const weeklyText = weeklyMax === 0 ? "— / 5" : `${weeklySum} / ${weeklyMax}`;

    // ------------------------------
    // RENDER
    // ------------------------------
    return (
        <div className="ch-content">
            <h1 className="ch-heading">Chores History</h1>

            {/* WEEKLY BOX (mniejszy i po prawej) */}
            <div className="weekly-rating-box" style={{ float: "right", marginTop: -20 }}>
                THIS WEEK'S RATING: <b>{weeklyText}</b>
            </div>

            {loading ? (
                <p className="ch-info">Loading...</p>
            ) : tasks.length === 0 ? (
                <p className="ch-empty">No historical tasks yet.</p>
            ) : (
                <div className="ch-table ch-history-scroll">
                    <div className="ch-table-header">
                        <span>Chore</span>
                        <span>Done By</span>
                        <span>Due Date</span>
                        <span>Status</span>
                        <span>Rating</span>
                    </div>

                    {tasks.map((t) => {
                        const myRating =
                            (t.ratings || []).find((r) => r.rated_by_profile_id === activeProfile?.id)
                                ?.rating || 0;

                        return (
                            <React.Fragment key={t.id}>
                                <div
                                    className="ch-table-row ch-table-row-clickable"
                                    onClick={() => expand(t.id)}
                                >
                                    <span>{t.title}</span>
                                    <span>{t.assignees?.[0]?.member?.name || "—"}</span>
                                    <span>{format(t.due_date)}</span>

                                    <span
                                        className={
                                            "ch-status " +
                                            (t.status === "done" || t.status === "verified"
                                                ? "completed"
                                                : "pending")
                                        }
                                    >
                                        {t.status.toUpperCase()}
                                    </span>

                                    <span>
                                        <RatingStars
                                            value={myRating}
                                            onChange={(v) => {
                                                if (myRating === 0) handleRate(t.id, v);
                                            }}
                                            readOnly={myRating > 0}
                                        />

                                    </span>
                                </div>

                                {expandedId === t.id && (
                                    <div className="ch-details-row">
                                        <div className="ch-details-box">
                                            <h3 className="ch-details-title">Task details</h3>

                                            <div className="ch-details-line">
                                                <div className="ch-details-label">Description:</div>
                                                <div className="ch-details-value">{t.description || "—"}</div>
                                            </div>

                                            <div className="ch-details-line">
                                                <div className="ch-details-label">Due:</div>
                                                <div className="ch-details-value">{format(t.due_date)}</div>
                                            </div>

                                            <h4 className="ch-history-subtitle">Events</h4>

                                            {historyLoading ? (
                                                <p className="ch-info">Loading…</p>
                                            ) : history.length === 0 ? (
                                                <p className="ch-empty">No events recorded.</p>
                                            ) : (
                                                <ul className="ch-history-list">
                                                    {history.map((h) => (
                                                        <li key={h.id} className="ch-history-item">
                                                            <span>{h.action}</span>
                                                            <span>{format(h.created_at)}</span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </React.Fragment>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
