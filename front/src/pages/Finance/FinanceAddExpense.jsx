import React, { useEffect, useState } from "react";
import "../../styles/FinanceAddExpense.css";
import {
    getCategories,
    addCategory,
    addTransaction,
    getFamilyMembers
} from "../../api/finances.js";

export default function FinanceAddExpense() {

    const [loading, setLoading] = useState(true);

    // FORM FIELDS
    const [amount, setAmount] = useState("");
    const [date, setDate] = useState(() => new Date().toISOString().split("T")[0]);
    const [description, setDescription] = useState("");

    // CATEGORIES
    const [categories, setCategories] = useState([]);
    const [selectedCategory, setSelectedCategory] = useState(null);

    // FAMILY MEMBERS
    const [members, setMembers] = useState([]);
    const [selectedMembers, setSelectedMembers] = useState([]);

    // ADD CATEGORY MODAL
    const [showCategoryModal, setShowCategoryModal] = useState(false);
    const [newCategoryName, setNewCategoryName] = useState("");

    useEffect(() => {
        async function load() {
            setLoading(true);

            const [catRes, membersRes] = await Promise.all([
                getCategories(),
                getFamilyMembers()
            ]);

            setCategories(catRes.data.categories || []);
            setMembers(membersRes.data.members || []);

            // auto-select first category
            if (catRes.data.categories?.length > 0) {
                setSelectedCategory(catRes.data.categories[0].id);
            }

            setLoading(false);
        }
        load();
    }, []);


    // SUBMIT EXPENSE
    async function handleSubmit(e) {
        e.preventDefault();

        if (!amount || !selectedCategory || selectedMembers.length === 0) {
            alert("Please fill all required fields.");
            return;
        }

        await addTransaction({
            amount: Number(amount),
            description,
            date,
            category_id: selectedCategory,
            participants: selectedMembers
        });

        // RESET FORM
        setAmount("");
        setDescription("");
        setSelectedMembers([]);

        alert("Expense added!");
    }


    // ADD NEW CATEGORY
    async function handleCreateCategory() {
        if (!newCategoryName.trim()) return;

        const res = await addCategory({ name: newCategoryName, type: "other" });
        const category = res.data.category;

        setCategories(prev => [...prev, category]);
        setSelectedCategory(category.id);

        setNewCategoryName("");
        setShowCategoryModal(false);
    }


    if (loading) return <div className="expense-loading">Loading...</div>;


    return (
        <div className="expense-page">

            <h1 className="expense-title">Add New Expense</h1>

            <form className="expense-form" onSubmit={handleSubmit}>

                {/* AMOUNT */}
                <div className="expense-field">
                    <label>Amount</label>
                    <input
                        type="number"
                        placeholder="$ 0.00"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        required
                    />
                </div>

                {/* DATE */}
                <div className="expense-field">
                    <label>Date</label>
                    <input
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        required
                    />
                </div>

                {/* DESCRIPTION */}
                <div className="expense-field">
                    <label>Description</label>
                    <input
                        type="text"
                        placeholder="e.g. Groceries from supermarket"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                    />
                </div>

                {/* CATEGORY SELECT */}
                <div className="expense-field">
                    <label>Category</label>

                    <div className="category-row">
                        <select
                            value={selectedCategory || ""}
                            onChange={(e) => setSelectedCategory(Number(e.target.value))}
                        >
                            {categories.map(cat => (
                                <option key={cat.id} value={cat.id}>
                                    {cat.name}
                                </option>
                            ))}
                        </select>

                        <button
                            type="button"
                            className="btn-add-category"
                            onClick={() => setShowCategoryModal(true)}
                        >
                            + Add
                        </button>
                    </div>
                </div>

                {/* PARTICIPANTS */}
                <div className="expense-field">
                    <label>Assign to family members (split cost)</label>

                    <div className="members-box">
                        {members.map(m => {

                            const selected = selectedMembers.includes(m.id);

                            return (
                                <div
                                    key={m.id}
                                    className={`member-option ${selected ? "selected" : ""}`}
                                    onClick={() => {
                                        if (selected) {
                                            setSelectedMembers(prev =>
                                                prev.filter(id => id !== m.id)
                                            );
                                        } else {
                                            setSelectedMembers(prev => [...prev, m.id]);
                                        }
                                    }}
                                >
                                    <span className="member-avatar" style={{ background: m.avatar_color }}>
                                        {m.name[0]}
                                    </span>

                                    <span>{m.name}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* SUBMIT */}
                <button className="expense-submit-btn" type="submit">
                    Add Expense
                </button>

            </form>


            {/* ADD CATEGORY MODAL */}
            {showCategoryModal && (
                <div className="modal-backdrop">
                    <div className="modal">

                        <h2>Add Category</h2>

                        <input
                            className="modal-input"
                            placeholder="Category name"
                            value={newCategoryName}
                            onChange={(e) => setNewCategoryName(e.target.value)}
                        />

                        <div className="modal-actions">
                            <button className="modal-btn cancel" onClick={() => setShowCategoryModal(false)}>
                                Cancel
                            </button>

                            <button className="modal-btn confirm" onClick={handleCreateCategory}>
                                Create
                            </button>
                        </div>

                    </div>
                </div>
            )}

        </div>
    );
}
