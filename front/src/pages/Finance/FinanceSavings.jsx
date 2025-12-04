import React, { useEffect, useState } from "react";
import "../../styles/FinanceSavings.css";
import { useOutletContext } from "react-router-dom";

import {
    getSavings,
    getCompletedSavings,
    createSavingsGoal,
    addToSavingsGoal
} from "../../api/finances.js";

export default function FinanceSavings() {
    const { activeProfile } = useOutletContext();

    const [goals, setGoals] = useState([]);
    const [completedGoals, setCompletedGoals] = useState([]);
    const [loading, setLoading] = useState(true);

    // New Goal Modal
    const [showGoalModal, setShowGoalModal] = useState(false);
    const [newGoalName, setNewGoalName] = useState("");
    const [newGoalTarget, setNewGoalTarget] = useState("");

    // Add Money Modal
    const [showMoneyModal, setShowMoneyModal] = useState(false);
    const [moneyGoalId, setMoneyGoalId] = useState(null);
    const [moneyAmount, setMoneyAmount] = useState("");
    const [maxAddable, setMaxAddable] = useState(0);

    async function loadGoals() {
        setLoading(true);
        const [activeRes, completedRes] = await Promise.all([
            getSavings("personal"),
            getCompletedSavings("personal")
        ]);

        setGoals(activeRes.data.goals || []);
        setCompletedGoals(completedRes.data.goals || []);
        setLoading(false);
    }

    useEffect(() => {
        if (activeProfile) {
            loadGoals();
        }
    }, [activeProfile]);

    async function handleCreateGoal() {
        try {
            await createSavingsGoal({
                name: newGoalName,
                target_amount: Number(newGoalTarget),
                scope: "personal",
            });

            setShowGoalModal(false);
            setNewGoalName("");
            setNewGoalTarget("");

            await loadGoals();
        } catch (e) {
            console.error("create personal goal error:", e);
        }
    }

    async function handleAddMoney() {
        try {
            await addToSavingsGoal({
                goal_id: moneyGoalId,
                amount: Number(moneyAmount),
            });

            setShowMoneyModal(false);
            setMoneyAmount("");

            await loadGoals();
        } catch (e) {
            console.error("add money error:", e);
        }
    }

    if (loading) return <div>Loading...</div>;

    return (
        <div className="savings-page">

            <div className="savings-header">
                <h1 className="savings-title">Savings & Goals</h1>
                <button
                    className="goal-add-btn"
                    onClick={() => setShowGoalModal(true)}
                >
                    + Add Goal
                </button>
            </div>

            {/* ACTIVE GOALS */}
            {goals.length === 0 && (
                <p style={{ opacity: 0.7 }}>No active goals yet. Add one!</p>
            )}

            {goals.map(g => {
                const remaining = g.target_amount - g.current_amount;
                const percent = Math.min(
                    Math.round((g.current_amount / g.target_amount) * 100),
                    100
                );

                return (
                    <div className="savings-card" key={g.id}>
                        <h2>{g.name}</h2>
                        <p>${g.current_amount} / ${g.target_amount}</p>

                        <div className="savings-progress">
                            <div
                                className="savings-progress-fill"
                                style={{ width: percent + "%" }}
                            />
                        </div>

                        <button
                            className="add-money-btn"
                            onClick={() => {
                                setMoneyGoalId(g.id);
                                setMaxAddable(remaining);
                                setShowMoneyModal(true);
                            }}
                        >
                            Add Money
                        </button>
                    </div>
                );
            })}

            {/* COMPLETED GOALS */}
            {completedGoals.length > 0 && (
                <div className="completed-section">
                    <h2 className="completed-title">Completed goals</h2>

                    {completedGoals.map(g => {
                        const percent = 100;

                        return (
                            <div className="savings-card completed" key={g.id}>
                                <h2>{g.name}</h2>
                                <p>${g.current_amount} / ${g.target_amount}</p>

                                <div className="savings-progress">
                                    <div
                                        className="savings-progress-fill"
                                        style={{ width: percent + "%" }}
                                    />
                                </div>

                                <div className="goal-complete-label">
                                    🎉 Goal completed
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* NEW GOAL MODAL */}
            {showGoalModal && (
                <div className="modal-backdrop">
                    <div className="modal">
                        <h2>Add New Savings Goal</h2>

                        <input
                            className="modal-input"
                            placeholder="Goal name"
                            value={newGoalName}
                            onChange={(e) => setNewGoalName(e.target.value)}
                        />

                        <input
                            className="modal-input"
                            type="number"
                            placeholder="Target amount"
                            value={newGoalTarget}
                            onChange={(e) => setNewGoalTarget(e.target.value)}
                        />

                        <div className="modal-actions">
                            <button
                                className="modal-btn cancel"
                                onClick={() => setShowGoalModal(false)}
                            >
                                Cancel
                            </button>
                            <button
                                className="modal-btn confirm"
                                onClick={handleCreateGoal}
                            >
                                Create
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ADD MONEY MODAL */}
            {showMoneyModal && (
                <div className="modal-backdrop">
                    <div className="modal">
                        <h2>Add Money</h2>

                        <p style={{ opacity: 0.7 }}>
                            Max allowed: <b>${maxAddable}</b>
                        </p>

                        <input
                            className="modal-input"
                            type="number"
                            placeholder="Amount"
                            value={moneyAmount}
                            max={maxAddable}
                            onChange={(e) =>
                                setMoneyAmount(
                                    Math.min(Number(e.target.value), maxAddable)
                                )
                            }
                        />

                        <div className="modal-actions">
                            <button
                                className="modal-btn cancel"
                                onClick={() => setShowMoneyModal(false)}
                            >
                                Cancel
                            </button>
                            <button
                                className="modal-btn confirm"
                                onClick={handleAddMoney}
                            >
                                Add
                            </button>
                        </div>
                    </div>
                </div>
            )}

        </div>
    );
}
