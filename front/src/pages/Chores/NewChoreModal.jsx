// src/pages/Chores/NewChoreModal.jsx
import React, { useEffect, useState } from "react";
import "../../styles/Chores.css";
import { createChore, getFamilyMembers } from "../../api/chores.js";

export default function NewChoreModal({ onClose, onCreated }) {
    const [familyMembers, setFamilyMembers] = useState([]);
    const [loadingMembers, setLoadingMembers] = useState(true);

    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [dueDate, setDueDate] = useState("");
    const [rewardPoints, setRewardPoints] = useState(10);

    const [assigneeId, setAssigneeId] = useState("");
    const [saving, setSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");

    useEffect(() => {
        async function loadMembers() {
            try {
                const res = await getFamilyMembers();
                setFamilyMembers(res.data.members || []);
            } catch (err) {
                console.error("members error", err);
            } finally {
                setLoadingMembers(false);
            }
        }

        loadMembers();
    }, []);

    async function handleSubmit(e) {
        e.preventDefault();
        setErrorMsg("");

        if (!title.trim()) {
            setErrorMsg("Title is required.");
            return;
        }

        try {
            setSaving(true);

            await createChore({
                title: title.trim(),
                description: description.trim() || null,
                due_date: dueDate ? new Date(dueDate).toISOString() : null,
                reward_points: Number(rewardPoints) || 10,
            });

            await onCreated();
        } catch (err) {
            console.error("create chore error", err);
            setErrorMsg(err?.response?.data?.error || "Could not create chore.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="ch-modal-backdrop">
            <div className="ch-modal">
                <div className="ch-modal-header">
                    <h2 className="ch-modal-title">New Chore</h2>
                    <button className="ch-modal-close" onClick={onClose}>✕</button>
                </div>

                <form className="ch-modal-form" onSubmit={handleSubmit}>

                    <div className="ch-modal-field">
                        <label>Title</label>
                        <input
                            className="ch-modal-input"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                        />
                    </div>

                    <div className="ch-modal-field">
                        <label>Description</label>
                        <textarea
                            className="ch-modal-textarea"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                        />
                    </div>

                    <div className="ch-modal-field">
                        <label>Due Date</label>
                        <input
                            className="ch-modal-input"
                            type="datetime-local"
                            value={dueDate}
                            onChange={(e) => setDueDate(e.target.value)}
                        />
                    </div>

                    <div className="ch-modal-field">
                        <label>Reward Points</label>
                        <input
                            className="ch-modal-input"
                            type="number"
                            min="1"
                            value={rewardPoints}
                            onChange={(e) => setRewardPoints(e.target.value)}
                        />
                    </div>

                    {errorMsg && <p className="ch-modal-error">{errorMsg}</p>}

                    <div className="ch-modal-actions">
                        <button className="ch-modal-btn ch-modal-btn-secondary" type="button" onClick={onClose}>
                            Cancel
                        </button>
                        <button className="ch-modal-btn ch-modal-btn-primary" type="submit" disabled={saving}>
                            {saving ? "Saving..." : "Create Chore"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
