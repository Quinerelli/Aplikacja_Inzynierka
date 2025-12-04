import React, { useEffect, useState } from "react";
import "../../styles/FinanceReports.css";
import { getReports } from "../../api/finances.js";

import {
    PieChart, Pie, Cell,
    BarChart, Bar, XAxis, YAxis, Tooltip, Legend,
    AreaChart, Area, CartesianGrid
} from "recharts";

export default function FinanceReports() {

    const [loading, setLoading] = useState(true);
    const [categoryData, setCategoryData] = useState([]);
    const [userData, setUserData] = useState([]);
    const [dailyData, setDailyData] = useState([]);
    const [top5, setTop5] = useState([]);

    useEffect(() => {
        async function load() {
            setLoading(true);
            const res = await getReports();
            setCategoryData(res.data.categoryChart || []);
            setUserData(res.data.userChart || []);
            setDailyData(res.data.dailyChart || []);
            setTop5(res.data.top5 || []);
            setLoading(false);
        }
        load();
    }, []);

    if (loading) return <div className="rep-loading">Loading reports...</div>;

    const COLORS = ["#00C49F", "#FFBB28", "#FF8042", "#8884d8", "#82ca9d"];

    return (
        <div className="reports-page">

            <h1 className="reports-title">📊 Financial Reports</h1>
            <p className="reports-sub">A colorful overview of your family spending!</p>

            {/* CATEGORY DONUT */}
            <div className="report-card">
                <h2>Spending by Category</h2>
                <PieChart width={400} height={300}>
                    <Pie
                        data={categoryData}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        outerRadius={110}
                        fill="#8884d8"
                        dataKey="value"
                        label
                    >
                        {categoryData.map((entry, index) => (
                            <Cell key={index} fill={COLORS[index % COLORS.length]} />
                        ))}
                    </Pie>
                    <Tooltip />
                </PieChart>
            </div>

            {/* USER BAR CHART */}
            <div className="report-card">
                <h2>Spending by Family Member</h2>
                <BarChart width={500} height={300} data={userData}>
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="value" fill="#00C49F" />
                </BarChart>
            </div>

            {/* DAILY TREND */}
            <div className="report-card">
                <h2>Daily Spending (Last 30 days)</h2>
                <AreaChart width={700} height={300} data={dailyData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip />
                    <Area type="monotone" dataKey="value" stroke="#8884d8" fill="#8884d8" />
                </AreaChart>
            </div>

            {/* TOP 5 */}
            <div className="report-card">
                <h2>Top 5 Biggest Expenses</h2>
                {top5.map(t => (
                    <div key={t.id} className="top-expense">
                        <strong>${t.amount}</strong> — {t.title}
                        <span className="top-meta">
                            ({t.category?.name}) • {t.profile?.name} • {t.date}
                        </span>
                    </div>
                ))}
            </div>

        </div>
    );
}
