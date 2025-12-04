import React from "react";
import { NavLink, Outlet, useOutletContext } from "react-router-dom";
import "../../styles/Finances.css";

export default function FinanceLayout() {
    const ctx = useOutletContext();

    return (
        <div className="fin-layout">

            {/* SIDEBAR */}
            <aside className="fin-sidebar">
                <h2 className="fin-sidebar-title">Family Finance</h2>

                <NavLink to="/finances" end className="fin-link">
                    💰 My Treasure
                </NavLink>

                <NavLink to="/finances/transactions" className="fin-link">
                    📘 Transactions
                </NavLink>

                <NavLink to="/finances/add" className="fin-link">
                    ➕ Add Expense
                </NavLink>

                <NavLink to="/finances/budget" className="fin-link">
                    📊 Budget
                </NavLink>

                {/* PERSONAL SAVINGS */}
                <NavLink to="/finances/savings" className="fin-link">
                    🌱 My Savings
                </NavLink>

                {/* FAMILY SAVINGS (NOWE) */}
                <NavLink to="/finances/family" className="fin-link">
                    🏡 Family Savings
                </NavLink>
                <NavLink to="/finances/reports" className="fin-link">
                    📈 Reports
                </NavLink>

            </aside>

            {/* MAIN PANEL */}
            <main className="fin-main">
                <Outlet context={ctx} />
            </main>
        </div>
    );
}
