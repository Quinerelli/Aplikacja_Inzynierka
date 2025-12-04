// src/pages/Chores/ChoresRatingView.jsx
import React, { useEffect, useState } from "react";
import "../../styles/Chores.css";
import { api } from "../../api/auth.js";
import { useOutletContext } from "react-router-dom";
import RatingStars from "../../components/RatingStars.jsx";

export default function ChoresRatingView() {
    const { activeProfile } = useOutletContext();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        async function load() {
            try {
                const res = await api.get(`/profiles/${activeProfile.id}/ratings`);
                const tasks = res.data.tasks || [];
                const ratings = res.data.ratings || [];

                // łączymy task → jego oceny
                const merged = tasks.map(t => ({
                    ...t,
                    ratings: ratings.filter(r => r.task_id === t.id)
                }));

                setItems(merged);
            } catch (err) {
                console.error("load ratings error", err);
            } finally {
                setLoading(false);
            }
        }
        load();
    }, [activeProfile]);

    // liczymy średnią profilu
    const allRatings = items.flatMap(t => t.ratings);
    const avg =
        allRatings.length === 0
            ? 0
            : (allRatings.reduce((s, r) => s + r.rating, 0) / allRatings.length).toFixed(2);

    // tygodniowa średnia
    const monday = (() => {
        const d = new Date();
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1);
        return new Date(d.setDate(diff));
    })();

    const weekly = allRatings.filter(r => new Date(r.created_at) >= monday);
    const weeklyAvg =
        weekly.length === 0
            ? 0
            : (weekly.reduce((s, r) => s + r.rating, 0) / weekly.length).toFixed(2);

    return (
        <div className="ch-content">
            <h1 className="ch-heading">My Performance</h1>
            <p className="ch-sub">
                Ratings received for tasks you completed.
            </p>

            <div className="rating-summary-box">
                <div className="rating-summary-item">
                    <div className="label">Overall Avg</div>
                    <div className="value">{avg} / 5 ⭐</div>
                </div>

                <div className="rating-summary-item">
                    <div className="label">This Week</div>
                    <div className="value">{weeklyAvg} / 5 ⭐</div>
                </div>
            </div>

            {loading ? (
                <p className="ch-info">Loading…</p>
            ) : (
                <div className="ch-table ch-history-scroll">
                    <div className="ch-table-header">
                        <span>Task</span>
                        <span>Due</span>
                        <span>Avg Rating</span>
                        <span>All Ratings</span>
                    </div>

                    {items.map((t) => {
                        const avg =
                            t.ratings.length === 0
                                ? 0
                                : (
                                    t.ratings.reduce((s, r) => s + r.rating, 0) /
                                    t.ratings.length
                                ).toFixed(2);

                        return (
                            <div key={t.id} className="ch-table-row">
                                <span>{t.title}</span>
                                <span>{new Date(t.due_date).toLocaleDateString()}</span>

                                <span>{avg} ⭐</span>

                                <span>
                                    {t.ratings.length === 0 ? (
                                        "No ratings yet"
                                    ) : (
                                        t.ratings.map((r, idx) => (
                                            <RatingStars key={idx} value={r.rating} readOnly />
                                        ))
                                    )}
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
