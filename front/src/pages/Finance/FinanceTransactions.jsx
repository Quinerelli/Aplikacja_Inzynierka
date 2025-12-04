import React, { useEffect, useState } from "react";
import "../../styles/FinanceTransactions.css";
import { getTransactions } from "../../api/finances.js";

export default function FinanceTransactions() {
    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        async function load() {
            try {
                const res = await getTransactions();
                setTransactions(res.data.transactions || []);
            } catch (err) {
                console.error("transactions error:", err);
            } finally {
                setLoading(false);
            }
        }
        load();
    }, []);

    if (loading) return <div className="fin-trans-loading">Loading...</div>;

    return (
        <div className="fin-trans-page">

            <h1 className="trans-title">The Story of Our Money</h1>
            <p className="trans-sub">
                A fun journal of our family’s spending adventures!
            </p>

            <div className="trans-list">
                {transactions.length === 0 && (
                    <div className="no-transactions">No expenses recorded yet.</div>
                )}

                {transactions.map(t => (
                    <div key={t.id} className="trans-item">

                        {/* LEFT ICON */}
                        <div className="trans-icon">
                            💰
                        </div>

                        {/* MAIN INFO */}
                        <div className="trans-info">
                            <div className="trans-name">{t.title}</div>

                            <div className="trans-meta-info">
                              <span className="trans-buyer">
                                Bought by <strong>{t.profile?.name || "Unknown"}</strong>
                              </span>

                                {t.participants?.length > 0 && (
                                    <span className="trans-participants">
                                        &nbsp;• Shared with{" "}
                                        {t.participants.map(p => p.member?.name).filter(Boolean).join(", ")}
                                    </span>
                                )}

                                <span className="trans-category">
                                    &nbsp;• Category: {t.category?.name || "None"}
                                  </span>
                            </div>

                        </div>

                        {/* RIGHT SIDE */}
                        <div className="trans-meta">
                            <div className="trans-amount">${t.amount}</div>
                            <div className="trans-date">
                                {new Date(t.date).toLocaleDateString()}
                            </div>
                        </div>
                    </div>
                ))}
            </div>

        </div>
    );
}
