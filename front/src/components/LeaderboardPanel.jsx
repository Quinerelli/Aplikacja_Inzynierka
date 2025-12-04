// src/components/LeaderboardPanel.jsx
import React from "react";
import "../styles/Leaderboard.css";

export default function LeaderboardPanel({ leaderboard = [] }) {
    return (
        <div className="leaderboard-panel">
            <h3 className="leaderboard-title">Leaderboard</h3>

            {leaderboard.length === 0 && (
                <p className="leaderboard-empty">No points yet.</p>
            )}

            {leaderboard.map((member, index) => (
                <div key={member.id} className="leaderboard-row">
                    <span className="leaderboard-rank">
                        {index === 0 && "🥇"}
                        {index === 1 && "🥈"}
                        {index === 2 && "🥉"}
                        {index > 2 && index + 1}
                    </span>

                    <span className="leaderboard-name">{member.name}</span>

                    <span className="leaderboard-points">
                        ⭐ {member.points || 0}
                    </span>
                </div>
            ))}
        </div>
    );
}
