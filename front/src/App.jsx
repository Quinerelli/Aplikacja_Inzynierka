import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";

import AppLayout from "./layouts/AppLayout.jsx";

// AUTH
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";

// ONBOARDING
import FamilyOnboarding from "./pages/FamilyOnboarding.jsx";

// DASHBOARD
import Dashboard from "./pages/Dashboard.jsx";

// CHORES
import Chores from "./pages/Chores/Chores.jsx";
import ChoresListView from "./pages/Chores/ChoresListView.jsx";
import ChoresHistoryView from "./pages/Chores/ChoresHistoryView.jsx";
import ChoresRatingView from "./pages/Chores/ChoresRatingView.jsx";
import ChoresQuestView from "./pages/Chores/ChoresQuestView.jsx";

// FINANCES (NEW)
import Finances from "./pages/Finance/Finances.jsx";
import FinanceOverview from "./pages/Finance/FinanceOverview.jsx";
import FinanceTransactions from "./pages/Finance/FinanceTransactions.jsx";
import FinanceAddExpense from "./pages/Finance/FinanceAddExpense.jsx";
import FinanceBudget from "./pages/Finance/FinanceBudget.jsx";
import FinanceSavings from "./pages/Finance/FinanceSavings.jsx";
import FamilySavings from "./pages/Finance/FamilySavings";
import FinanceReports from "./pages/Finance/FinanceReports.jsx";

export default function App() {
    return (
        <Routes>

            {/* AUTH */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/onboarding" element={<FamilyOnboarding />} />

            {/* =======================================
                 APP LAYOUT – everything after login
            ======================================== */}
            <Route element={<AppLayout />}>

                {/* DASHBOARD */}
                <Route path="/dashboard" element={<Dashboard />} />

                {/* CHORES */}
                <Route path="/chores" element={<Chores />}>
                    <Route index element={<ChoresListView />} />
                    <Route path="my" element={<ChoresListView />} />
                    <Route path="assigned" element={<ChoresListView />} />
                    <Route path="completed" element={<ChoresListView />} />
                    <Route path="history" element={<ChoresHistoryView />} />
                    <Route path="rating" element={<ChoresRatingView />} />
                    <Route path="quests" element={<ChoresQuestView />} />
                </Route>

                {/* FINANCES */}
                <Route path="/finances" element={<Finances />}>
                    <Route index element={<FinanceOverview />} />
                    <Route path="transactions" element={<FinanceTransactions />} />
                    <Route path="add" element={<FinanceAddExpense />} />
                    <Route path="budget" element={<FinanceBudget />} />
                    <Route path="savings" element={<FinanceSavings />} />

                    {/* ✔ POPRAWIONA ŚCIEŻKA */}
                    <Route path="family" element={<FamilySavings />} />
                    <Route path="/finances/reports" element={<FinanceReports />} />
                </Route>


                {/* CALENDAR – placeholder for now */}
                <Route path="/calendar" element={<div style={{ padding: 40 }}>Calendar coming soon...</div>} />

            </Route>

            {/* DEFAULT redirect */}
            <Route path="*" element={<Navigate to="/dashboard" />} />
        </Routes>
    );
}
