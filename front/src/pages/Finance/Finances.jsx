import React from "react";
import { NavLink, Outlet, useOutletContext } from "react-router-dom";
import "../../styles/Finances.css";

export default function Finances() {
    const { activeProfile } = useOutletContext();

    return (
        <div className="fin-wrapper">
            <div className="fin-layout">

                <aside className="fin-sidebar">
                    <div className="fin-sidebar-title">💰 Finance</div>

                    <NavLink to="/finances" end className="fin-sidebar-link">
                        My Treasure
                    </NavLink>
                    <NavLink to="/finances/transactions" className="fin-sidebar-link">
                        Transactions
                    </NavLink>
                    <NavLink to="/finances/add" className="fin-sidebar-link">
                        Add Expense
                    </NavLink>
                    <NavLink to="/finances/budget" className="fin-sidebar-link">
                        Budget
                    </NavLink>
                    <NavLink to="/finances/savings" className="fin-sidebar-link">
                        Savings
                    </NavLink>
                    <NavLink to="/finances/family" className="fin-sidebar-link">
                        🏡 Family Savings
                    </NavLink>
                    <NavLink to="/finances/reports" className="fin-sidebar-link">
                        📈 Reports
                    </NavLink>
                </aside>

                <main className="fin-main">
                    <Outlet context={{ activeProfile }} />
                </main>

            </div>
        </div>
    );
}
