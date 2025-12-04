import { api } from "./auth.js";

export function getNotifications() {
    return api.get("/notifications");
}

export function markNotificationRead(id) {
    return api.post(`/notifications/read/${id}`);
}

export function markAllNotificationsRead() {
    return api.post(`/notifications/read-all`);
}
