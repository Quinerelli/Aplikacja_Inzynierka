import React, { useEffect, useState } from "react";
import "../../styles/FinanceSavings.css";
import { getSavings } from "../../api/finances";

export default function FinanceSavingsCompleted() {
    const [personal, setPersonal] = useState([]);
    const [family, setFamily] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        async function load() {
            const p = await getSavings("personal_completed");
            const f = await getSavings("family_completed");

            setPersonal(p.data.goals || []);
            setFamily(f.data.goals || []);
            setLoading(false);
        }
        load();
    }, []);

    if (loading) return <div>Loading...</div>;

    return (
        <div className="savings-page">

            <h1 className="savings-title">Completed Goals 🎉</h1>

            <h2>Personal Goals</h2>
            {personal.length === 0 && <p>No finished personal goals.</p>}
            {personal.map(g => (
                <div className="savings-card completed" key={g.id}>
                    <h3>{g.name}</h3>
                    <p>Target: ${g.target_amount}</p>
                </div>
            ))}

            <h2 style={{ marginTop: 30 }}>Family Goals</h2>
            {family.length === 0 && <p>No finished family goals.</p>}
            {family.map(g => (
                <div className="savings-card completed" key={g.id}>
                    <h3>{g.name}</h3>
                    <p>Target: ${g.target_amount}</p>
                </div>
            ))}
        </div>
    );
}
