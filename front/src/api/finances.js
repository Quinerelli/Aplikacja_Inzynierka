import { api } from "./auth.js";

export const getCategories = () => api.get("/finances/categories");
export const addCategory = (data) => api.post("/finances/categories", data);

export const getCategorySummary = () =>
    api.get("/finances/categories/summary");

export const getFinanceOverview = () =>
    api.get("/finances/overview");

export const getTransactions = () =>
    api.get("/finances/transactions");

export const addTransaction = (payload) =>
    api.post("/finances/transactions", payload);

export const getBudget = () =>
    api.get("/finances/budget");

export async function setBudgetLimit(payload) {
    return api.post("/finances/budget/category", payload);
}

export const getSavings = (scope = "personal") =>
    api.get(`/finances/savings?scope=${scope}`);

export const createSavingsGoal = (payload) =>
    api.post("/finances/savings/new", payload);

export const addToSavingsGoal = (payload) =>
    api.post("/finances/savings/add", payload);

export const getCompletedSavings = (scope = "personal") =>
    api.get(`/finances/savings/completed?scope=${scope}`);

export function getFamilyMembers() {
    return api.get("/families/me/members");
}

export const getReports = () => api.get("/finances/reports");

export const getMonthlyBudget = () =>
    api.get("/finances/budget/month");

export const setMonthlyBudget = (payload) =>
    api.post("/finances/budget/month", payload);


export const setCategoryLimit = (payload) =>
    api.post("/finances/budget/category", payload);


