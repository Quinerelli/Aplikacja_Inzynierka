import React, { useEffect, useState } from "react";
import "../../styles/FinanceOverview.css";
import { getFinanceOverview } from "../../api/finances.js";

export default function FinanceOverview() {

    const [categories, setCategories] = useState([]);
    const [expenses, setExpenses] = useState([]);
    const [goals, setGoals] = useState([]);

    useEffect(() => {
        async function load() {
            try {
                const res = await getFinanceOverview();
                setCategories(res.data.categories || []);
                setExpenses(res.data.expenses || []);
                setGoals(res.data.goals || []);
            } catch (err) {
                console.error("finance overview error:", err);
            }
        }
        load();
    }, []);

    // Wyliczenia dla wyglądu:
    const goal = goals[0]; // tymczasowo 1 cel
    const goalCurrent = goal?.current_amount || 0;
    const goalTarget = goal?.target_amount || 1;
    const percent = Math.round((goalCurrent / goalTarget) * 100);

    const categoryData = categories.map(c => ({
        name: c.categories?.name,
        color: c.categories?.color || "#999",
        spent: expenses
            .filter(e => e.category_id === c.category_id)
            .reduce((s,e)=>s+e.amount, 0),
        limit: c.limit_amount
    }));

    const totalSpent = expenses.reduce((a,b)=>a + b.amount, 0);

    return (
        <div className="fin-overview">

            <h1 className="fin-title">Monthly Treasure Chest</h1>
            <p className="fin-sub">Fill up your chest by saving money!</p>

            <div className="fin-grid">

                {/* LEFT */}
                <div className="fin-left">

                    {/* TREASURE PROGRESS */}
                    <div className="fin-card treasure-card">
                        <h2 className="card-title">Treasure Progress</h2>

                        <div className="treasure-img"></div>

                        <div className="treasure-amount">
                            ${goalCurrent} / ${goalTarget}
                        </div>

                        <div className="treasure-bar">
                            <div
                                className="treasure-bar-fill"
                                style={{ width: percent + "%" }}
                            ></div>
                        </div>

                        <p className="treasure-note">
                            You're doing amazing! Keep it up!
                        </p>
                    </div>

                    {/* CATEGORIES */}
                    <div className="fin-card">
                        <div className="card-header">
                            <h2 className="card-title">Spending Categories</h2>
                            <button className="add-category-btn">+ Add Category</button>
                        </div>

                        {categoryData.map((c, idx) => (
                            <div key={idx} className="cat-row">

                                <div className="cat-icon"
                                     style={{ color: c.color }}>
                                    ●
                                </div>

                                <div className="cat-info">
                                    <div className="cat-name">{c.name}</div>
                                    <div className="cat-sub">
                                        ${c.spent} / ${c.limit}
                                    </div>

                                    <div className="cat-bar">
                                        <div
                                            className="cat-bar-fill"
                                            style={{
                                                width: (c.spent / c.limit) * 100 + "%",
                                                background: c.color
                                            }}
                                        />
                                    </div>
                                </div>

                                <div className="cat-percent">
                                    {Math.round((c.spent / c.limit) * 100)}%
                                </div>
                            </div>
                        ))}
                    </div>

                </div>

                {/* RIGHT */}
                <div className="fin-right">

                    {/* MAP */}
                    <div className="fin-card">
                        <h2 className="card-title">Treasure Map (Spending)</h2>

                        <div className="map-list">
                            {categoryData.map((c, idx) => (
                                <div key={idx} className="map-row">
                                    <div className="map-name">
                                        <span className="map-dot" style={{ background: c.color }}></span>
                                        {c.name}
                                    </div>
                                    <div className="map-value">
                                        {Math.round((c.spent / totalSpent) * 100) || 0}%
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* MILESTONE */}
                    <div className="fin-card milestone-card">
                        <h2 className="card-title">🏆 Milestone Unlocked!</h2>
                        <p className="milestone-text">
                            You've saved {percent}% of your goal!
                        </p>
                        <button className="play-sound-btn">Play Sound</button>
                    </div>

                </div>

            </div>
        </div>
    );
}
