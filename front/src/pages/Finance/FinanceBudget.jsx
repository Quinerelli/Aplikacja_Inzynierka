import React, { useEffect, useState } from "react";
import "../../styles/FinanceBudget.css";
import {
    getCategorySummary,
    getMonthlyBudget,
    setMonthlyBudget,
    setCategoryLimit
} from "../../api/finances";

export default function FinanceBudget() {

    const [summary, setSummary] = useState([]);
    const [totalSpent, setTotalSpent] = useState(0);
    const [totalLimit, setTotalLimit] = useState(0);

    const [monthlyInput, setMonthlyInput] = useState("");

    const [editing, setEditing] = useState(null);
    const [catInput, setCatInput] = useState("");

    useEffect(() => {
        loadData();
    }, []);

    async function loadData() {
        const sumRes = await getCategorySummary();
        const budRes = await getMonthlyBudget();

        setSummary(sumRes.data.summary || []);
        setTotalSpent(budRes.data.totalSpent || 0);
        setTotalLimit(budRes.data.limit || 0);
    }

    async function saveMonthlyLimit() {
        if (!monthlyInput) return;
        await setMonthlyBudget({ total_limit: Number(monthlyInput) });
        setMonthlyInput("");
        loadData();
    }

    async function saveCategory(catId) {
        if (!catInput) return;

        const newLimit = Number(catInput);

        // 1️⃣ Oblicz sumę obecnych limitów (bez aktualnie edytowanej kategorii)
        const sumOtherLimits = summary
            .filter(c => c.category_id !== catId)
            .reduce((sum, c) => sum + Number(c.limit_amount || 0), 0);

        // 2️⃣ Oblicz nową łączną sumę
        const newTotal = sumOtherLimits + newLimit;

        // 3️⃣ Sprawdź z miesięcznym limitem
        if (totalLimit > 0 && newTotal > totalLimit) {
            alert(
                `This limit exceeds your monthly budget.\n\n` +
                `Monthly budget: $${totalLimit}\n` +
                `Current category limits total: $${sumOtherLimits}\n` +
                `New total would be: $${newTotal}`
            );
            return; // STOP — nie zapisujemy
        }

        // 4️⃣ Zapis do bazy jeśli OK
        await setCategoryLimit({
            category_id: catId,
            limit_amount: newLimit
        });

        setEditing(null);
        setCatInput("");
        loadData();
    }


    return (
        <div className="budget-page">

            <h1 className="budget-title">Monthly Budget</h1>

            {/* TOP SUMMARY BOX */}
            <div className="budget-summary-card">
                <h3>Total Monthly Budget</h3>
                <div className="budget-total-row">
                    <strong>${totalSpent}</strong>
                    <span>/</span>
                    <strong>${totalLimit}</strong>
                </div>

                <div className="budget-progress">
                    <div
                        className="budget-progress-fill"
                        style={{
                            width: totalLimit
                                ? `${Math.min(100, (totalSpent / totalLimit) * 100)}%`
                                : "0%"
                        }}
                    />
                </div>

                <p className="budget-used">
                    {totalLimit ? Math.round((totalSpent / totalLimit) * 100) : 0}% used
                </p>

                <div className="budget-input-row">
                    <input
                        className="budget-input"
                        placeholder="Enter monthly budget"
                        type="number"
                        value={monthlyInput}
                        onChange={(e) => setMonthlyInput(e.target.value)}
                    />
                    <button className="budget-btn save" onClick={saveMonthlyLimit}>
                        Save
                    </button>
                </div>
            </div>

            {/* CATEGORY GRID */}
            <div className="budget-grid">
                {summary.map((cat) => {
                    const spent = Number(cat.total_spent || 0);
                    const limit = Number(cat.limit_amount || 0);
                    const percent = limit ? Math.min(100, Math.round((spent / limit) * 100)) : 0;

                    return (
                        <div
                            key={cat.category_id}
                            className="budget-card"   // ➜ białe minimalistyczne tło
                        >

                            <div className="budget-card-header">
                                <h4>{cat.name}</h4>
                                <p>${spent} / ${limit}</p>
                            </div>

                            <div className="budget-progress small">
                                <div
                                    className="budget-progress-fill small"
                                    style={{ width: percent + "%" }}
                                />
                            </div>

                            {editing === cat.category_id ? (
                                <div className="budget-edit-row">
                                    <input
                                        type="number"
                                        className="budget-input small"
                                        value={catInput}
                                        placeholder="Limit"
                                        onChange={(e) => setCatInput(e.target.value)}
                                    />
                                    <button className="budget-btn save small"
                                            onClick={() => saveCategory(cat.category_id)}>
                                        Save
                                    </button>
                                    <button className="budget-btn cancel small"
                                            onClick={() => setEditing(null)}>
                                        X
                                    </button>
                                </div>
                            ) : (
                                <button
                                    className="budget-btn set"
                                    onClick={() => {
                                        setEditing(cat.category_id);
                                        setCatInput("");
                                    }}>
                                    Set Limit
                                </button>
                            )}

                        </div>
                    );
                })}
            </div>

        </div>
    );
}
