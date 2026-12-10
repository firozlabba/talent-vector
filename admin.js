
/* =========================================================
   TALENT VECTOR — ADMIN CONSOLE
   API Integration | User Management | Analytics | Settings
========================================================= */

(() => {
    "use strict";

    // -----------------------------------------------------
    // CONFIGURATION
    // -----------------------------------------------------

    const IS_LOCAL =
        location.hostname === "localhost" ||
        location.hostname === "127.0.0.1";

    const API_BASE_URL = IS_LOCAL
        ? "https://talent-vector.onrender.com"
        : "https://talent-vector.onrender.com";

    const $ = (selector) => document.querySelector(selector);
    const $$ = (selector) => document.querySelectorAll(selector);

    const state = {
        currentUser: null,
        usersPage: 1,
        usersTotalPages: 1,
        activityPage: 1,
        activityTotalPages: 1,
        selectedBlockUser: null,
        selectedUnblockUser: null,
        searchTimer: null
    };

    // -----------------------------------------------------
    // HELPERS
    // -----------------------------------------------------

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function formatDate(value) {
        if (!value) return "—";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return "—";

        return date.toLocaleString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    function formatFileSize(bytes) {
        if (bytes === null || bytes === undefined) return "—";

        const size = Number(bytes);

        if (!Number.isFinite(size)) return "—";
        if (size < 1024) return `${size} B`;
        if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;

        return `${(size / (1024 * 1024)).toFixed(2)} MB`;
    }

    function showToast(message, type = "success") {
        const container = $("#toastContainer");
        if (!container) return;

        const toast = document.createElement("div");
        toast.className = `toast ${type}`;
        toast.textContent = message;

        container.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = "0";
            toast.style.transform = "translateX(15px)";

            setTimeout(() => toast.remove(), 300);
        }, 3500);
    }

    function setLoading(element, message, colspan = 4) {
        if (!element) return;

        element.innerHTML = `
            <tr>
                <td colspan="${colspan}" class="loading-state">
                    ${escapeHTML(message)}
                </td>
            </tr>
        `;
    }

    function setButtonLoading(button, loading, originalText) {
        if (!button) return;

        button.disabled = loading;

        if (loading) {
            button.dataset.originalText = button.textContent;
            button.textContent = "Please wait...";
        } else {
            button.textContent =
                button.dataset.originalText || originalText;
        }
    }

    // -----------------------------------------------------
    // API REQUEST HANDLER
    // -----------------------------------------------------

    async function apiRequest(endpoint, options = {}) {
        const config = {
            method: options.method || "GET",
            credentials: "include",
            headers: {
                ...(options.body ? { "Content-Type": "application/json" } : {}),
                ...(options.headers || {})
            },
            ...(options.body ? { body: JSON.stringify(options.body) } : {})
        };

        const response = await fetch(
            `${API_BASE_URL}${endpoint}`,
            config
        );

        const data = await response.json().catch(() => ({}));

        if (!response.ok || data.success === false) {
            const error = new Error(
                data.message || `Request failed (${response.status})`
            );

            error.status = response.status;
            throw error;
        }

        return data;
    }

    // -----------------------------------------------------
    // AUTHENTICATION AND ADMIN ACCESS
    // -----------------------------------------------------

    async function verifyAdminSession() {
        try {
            const data = await apiRequest("/api/auth/me");

            if (!data.user) {
                window.location.replace("login.html");
                return false;
            }

            if (data.user.role !== "admin") {
                showToast("Admin access required.", "error");

                setTimeout(() => {
                    window.location.replace("dashboard.html");
                }, 900);

                return false;
            }

            state.currentUser = data.user;

            const name = data.user.name || "Administrator";
            const initial = name.trim().charAt(0).toUpperCase() || "A";

            if ($("#adminName")) $("#adminName").textContent = name;
            if ($("#welcomeName")) $("#welcomeName").textContent = name;
            if ($("#adminAvatar")) $("#adminAvatar").textContent = initial;
            if ($("#topbarAvatar")) $("#topbarAvatar").textContent = initial;

            localStorage.setItem("talentVectorUser", JSON.stringify({
                name: data.user.name,
                email: data.user.email
            }));

            return true;

        } catch (error) {
            console.error("Admin session verification:", error);

            if (error.status === 401) {
                localStorage.removeItem("talentVectorLoggedIn");
                window.location.replace("login.html");
                return false;
            }

            showToast(
                "Unable to verify your session. Please try again.",
                "error"
            );

            return false;
        }
    }

    async function logout() {
        const button = $("#logoutBtn");
        setButtonLoading(button, true);

        try {
            await apiRequest("/api/auth/logout", {
                method: "POST"
            });
        } catch (error) {
            console.error("Logout error:", error);
        } finally {
            localStorage.removeItem("talentVectorLoggedIn");
            localStorage.removeItem("talentVectorUser");
            window.location.replace("login.html");
        }
    }

    // -----------------------------------------------------
    // NAVIGATION
    // -----------------------------------------------------

    function switchSection(sectionName) {
        const validSections = [
            "overview",
            "users",
            "analytics",
            "activities",
            "settings"
        ];

        if (!validSections.includes(sectionName)) return;

        $$(".nav-item").forEach(item => {
            item.classList.toggle(
                "active",
                item.dataset.section === sectionName
            );
        });

        $$(".admin-section").forEach(section => {
            section.classList.toggle(
                "active",
                section.id === `section-${sectionName}`
            );
        });

        const activeButton = $(
            `.nav-item[data-section="${sectionName}"]`
        );

        const title = activeButton?.textContent.trim() || "Overview";

        if ($("#breadcrumbTitle")) {
            $("#breadcrumbTitle").textContent = title;
        }

        $("#sidebar")?.classList.remove("mobile-open");

        if (sectionName === "overview") loadDashboard();
        if (sectionName === "users") loadUsers();
        if (sectionName === "analytics") loadAnalytics();
        if (sectionName === "activities") loadActivities();
        if (sectionName === "settings") loadSettings();
    }

    $$(".nav-item").forEach(button => {
        button.addEventListener("click", () => {
            switchSection(button.dataset.section);
        });
    });

    $("#menuToggle")?.addEventListener("click", () => {
        $("#sidebar")?.classList.toggle("mobile-open");
    });

    $("#logoutBtn")?.addEventListener("click", logout);

    // -----------------------------------------------------
    // DASHBOARD OVERVIEW
    // -----------------------------------------------------

    async function loadDashboard() {
        try {
            const [dashboardData, activityData] = await Promise.all([
                apiRequest("/api/admin/dashboard"),
                apiRequest("/api/admin/activity-logs?page=1&per_page=5")
            ]);

            const stats = dashboardData.dashboard || {};

            updateText("totalUsers", stats.total_users);
            updateText("activeUsers", stats.active_users);
            updateText("totalResumes", stats.total_resumes);
            updateText("totalAnalyses", stats.total_analyses);

            updateText("healthActive", stats.active_users);
            updateText("healthBlocked", stats.blocked_users);
            updateText("healthAnalyses", stats.total_analyses);

            updateHealthBars(stats);

            renderOverviewActivities(activityData.activities || []);

        } catch (error) {
            console.error("Dashboard loading:", error);
            showToast(error.message || "Could not load dashboard.", "error");
        }
    }

    function updateText(id, value) {
        const element = document.getElementById(id);

        if (element) {
            element.textContent =
                value === null || value === undefined ? "0" : value;
        }
    }

    function updateHealthBars(stats) {
        const active = Number(stats.active_users) || 0;
        const blocked = Number(stats.blocked_users) || 0;
        const total = active + blocked;

        const activePercent = total ? (active / total) * 100 : 0;
        const blockedPercent = total ? (blocked / total) * 100 : 0;

        const analyses = Number(stats.total_analyses) || 0;
        const resumes = Number(stats.total_resumes) || 0;
        const analysisPercent = resumes
            ? Math.min((analyses / resumes) * 100, 100)
            : 0;

        setBar("activeBar", activePercent);
        setBar("blockedBar", blockedPercent);
        setBar("analysisBar", analysisPercent);
    }

    function setBar(id, percentage) {
        const element = document.getElementById(id);

        if (element) {
            element.style.width = `${Math.max(0, Math.min(100, percentage))}%`;
        }
    }

    function renderOverviewActivities(activities) {
        const container = $("#overviewActivities");
        if (!container) return;

        if (!activities.length) {
            container.innerHTML = `
                <div class="empty-state">No recent activity yet.</div>
            `;
            return;
        }

        container.innerHTML = activities.map(activity => `
            <div class="activity-item">
                <div class="activity-dot"></div>
                <div class="activity-content">
                    <strong>${escapeHTML(activity.event_type || "Activity")}</strong>
                    <p>${escapeHTML(activity.description || "No description")}</p>
                    <small>
                        ${escapeHTML(activity.user?.name || "System")}
                        · ${escapeHTML(formatDate(activity.created_at))}
                    </small>
                </div>
            </div>
        `).join("");
    }

    $("#refreshDashboard")?.addEventListener("click", loadDashboard);

    // -----------------------------------------------------
    // USER MANAGEMENT
    // -----------------------------------------------------

    async function loadUsers() {
        const tbody = $("#usersTableBody");

        setLoading(tbody, "Loading users...", 5);

        const search = $("#userSearch")?.value.trim() || "";

        const params = new URLSearchParams({
            page: state.usersPage,
            per_page: 10,
            search
        });

        try {
            const data = await apiRequest(
                `/api/admin/users?${params.toString()}`
            );

            const users = data.users || [];
            const pagination = data.pagination || {};

            state.usersTotalPages = Math.max(
                Number(pagination.pages) || 1,
                1
            );

            renderUsers(users);
            updateText("usersTotal", pagination.total || 0);

            const activeCount = users.filter(
                user => user.status === "active"
            ).length;

            const blockedCount = users.filter(
                user => user.status === "blocked"
            ).length;

            updateText("usersActive", activeCount);
            updateText("usersBlocked", blockedCount);

            updateText("usersPageNumber", state.usersPage);

            if ($("#usersPaginationInfo")) {
                $("#usersPaginationInfo").textContent =
                    `Showing ${users.length} of ${pagination.total || 0} users`;
            }

            if ($("#usersPrev")) {
                $("#usersPrev").disabled = state.usersPage <= 1;
            }

            if ($("#usersNext")) {
                $("#usersNext").disabled =
                    state.usersPage >= state.usersTotalPages;
            }

        } catch (error) {
            console.error("Users loading:", error);

            if (tbody) {
                tbody.innerHTML = `
                    <tr><td colspan="5" class="loading-state">
                        ${escapeHTML(error.message)}
                    </td></tr>
                `;
            }

            showToast("Could not load users.", "error");
        }
    }

    function renderUsers(users) {
        const tbody = $("#usersTableBody");
        if (!tbody) return;

        if (!users.length) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="5" class="empty-state">
                        No users found.
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = users.map(user => {
            const isAdmin = user.role === "admin";
            const isBlocked = user.status === "blocked";

            let actionButton = "";

            if (!isAdmin && isBlocked) {
                actionButton = `
                    <button class="primary-btn table-action"
                        data-action="unblock"
                        data-user-id="${user.id}">
                        Unblock
                    </button>
                `;
            } else if (!isAdmin) {
                actionButton = `
                    <button class="danger-btn table-action"
                        data-action="block"
                        data-user-id="${user.id}">
                        Block
                    </button>
                `;
            } else {
                actionButton = `<span class="admin-label">Protected</span>`;
            }

            return `
                <tr>
                    <td>
                        <div class="user-cell">
                            <strong>${escapeHTML(user.name)}</strong>
                            <small>${escapeHTML(user.email)}</small>
                        </div>
                    </td>
                    <td>
                        <span class="role-label">${escapeHTML(user.role)}</span>
                    </td>
                    <td>
                        <span class="status-badge status-${escapeHTML(user.status)}">
                            ${escapeHTML(user.status)}
                        </span>
                        ${isBlocked && user.block_reason
                            ? `<small class="block-reason">${escapeHTML(user.block_reason)}</small>`
                            : ""}
                    </td>
                    <td>${escapeHTML(formatDate(user.created_at))}</td>
                    <td>${actionButton}</td>
                </tr>
            `;
        }).join("");
    }

    $("#usersTableBody")?.addEventListener("click", event => {
        const button = event.target.closest("[data-action]");
        if (!button) return;

        const userId = Number(button.dataset.userId);

        if (button.dataset.action === "block") {
            openBlockModal(userId);
        }

        if (button.dataset.action === "unblock") {
            openUnblockModal(userId);
        }
    });

    $("#userSearch")?.addEventListener("input", () => {
        clearTimeout(state.searchTimer);

        state.searchTimer = setTimeout(() => {
            state.usersPage = 1;
            loadUsers();
        }, 350);
    });

    $("#usersPrev")?.addEventListener("click", () => {
        if (state.usersPage > 1) {
            state.usersPage--;
            loadUsers();
        }
    });

    $("#usersNext")?.addEventListener("click", () => {
        if (state.usersPage < state.usersTotalPages) {
            state.usersPage++;
            loadUsers();
        }
    });

    $("#refreshUsers")?.addEventListener("click", loadUsers);

    // -----------------------------------------------------
    // BLOCK USER
    // -----------------------------------------------------

    function openBlockModal(userId) {
        state.selectedBlockUser = userId;

        if ($("#blockReason")) {
            $("#blockReason").value = "";
        }

        $("#blockModal")?.classList.add("open");
    }

    function closeBlockModal() {
        $("#blockModal")?.classList.remove("open");
        state.selectedBlockUser = null;
    }

    $("#closeBlockModal")?.addEventListener("click", closeBlockModal);
    $("#cancelBlock")?.addEventListener("click", closeBlockModal);

    $("#blockModal")?.addEventListener("click", event => {
        if (event.target.id === "blockModal") closeBlockModal();
    });

    $("#confirmBlock")?.addEventListener("click", async () => {
        const userId = state.selectedBlockUser;
        const reason = $("#blockReason")?.value.trim() || "";

        if (!userId) return;

        if (!reason) {
            showToast("Please enter a reason for blocking.", "error");
            $("#blockReason")?.focus();
            return;
        }

        const button = $("#confirmBlock");
        setButtonLoading(button, true);

        try {
            const data = await apiRequest(
                `/api/admin/users/${userId}/block`,
                {
                    method: "POST",
                    body: { reason }
                }
            );

            closeBlockModal();
            showToast(data.message || "User blocked successfully.");

            await Promise.all([
                loadUsers(),
                loadDashboard()
            ]);

        } catch (error) {
            showToast(error.message || "Could not block user.", "error");
        } finally {
            setButtonLoading(button, false, "Confirm block");
        }
    });

    // -----------------------------------------------------
    // UNBLOCK USER
    // -----------------------------------------------------

    function openUnblockModal(userId) {
        state.selectedUnblockUser = userId;
        $("#confirmModal")?.classList.add("open");
    }

    function closeUnblockModal() {
        $("#confirmModal")?.classList.remove("open");
        state.selectedUnblockUser = null;
    }

    $("#closeConfirmModal")?.addEventListener("click", closeUnblockModal);
    $("#cancelUnblock")?.addEventListener("click", closeUnblockModal);

    $("#confirmModal")?.addEventListener("click", event => {
        if (event.target.id === "confirmModal") closeUnblockModal();
    });

    $("#confirmUnblock")?.addEventListener("click", async () => {
        const userId = state.selectedUnblockUser;
        if (!userId) return;

        const button = $("#confirmUnblock");
        setButtonLoading(button, true);

        try {
            const data = await apiRequest(
                `/api/admin/users/${userId}/unblock`,
                { method: "POST" }
            );

            closeUnblockModal();
            showToast(data.message || "User unblocked successfully.");

            await Promise.all([
                loadUsers(),
                loadDashboard()
            ]);

        } catch (error) {
            showToast(error.message || "Could not unblock user.", "error");
        } finally {
            setButtonLoading(button, false, "Unblock user");
        }
    });

    // -----------------------------------------------------
    // RESUME ANALYTICS
    // -----------------------------------------------------

    async function loadAnalytics() {
        const tbody = $("#resumeTableBody");

        setLoading(tbody, "Loading resume analytics...", 4);

        try {
            const data = await apiRequest("/api/admin/resume-analytics");
            const analytics = data.analytics || {};

            updateText("analyticsResumes", analytics.total_resumes);
            updateText("analyticsAnalyses", analytics.total_analyses);
            updateText("analyticsCompleted", analytics.completed_analyses);
            updateText("analyticsFailed", analytics.failed_analyses);

            renderRecentUploads(analytics.recent_uploads || []);

        } catch (error) {
            console.error("Analytics loading:", error);

            if (tbody) {
                tbody.innerHTML = `
                    <tr><td colspan="4" class="loading-state">
                        ${escapeHTML(error.message)}
                    </td></tr>
                `;
            }

            showToast("Could not load resume analytics.", "error");
        }
    }

    function renderRecentUploads(uploads) {
        const tbody = $("#resumeTableBody");
        if (!tbody) return;

        if (!uploads.length) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="4" class="empty-state">
                        No resume uploads yet.
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = uploads.map(upload => `
            <tr>
                <td>
                    <div class="user-cell">
                        <strong>${escapeHTML(upload.filename)}</strong>
                        <small>${escapeHTML((upload.file_type || "").toUpperCase())}</small>
                    </div>
                </td>
                <td>
                    <strong>${escapeHTML(upload.user?.name || "Unknown")}</strong>
                    <small>${escapeHTML(upload.user?.email || "")}</small>
                </td>
                <td>${escapeHTML(formatFileSize(upload.file_size))}</td>
                <td>${escapeHTML(formatDate(upload.uploaded_at))}</td>
            </tr>
        `).join("");
    }

    $("#refreshAnalytics")?.addEventListener("click", loadAnalytics);

    // -----------------------------------------------------
    // ACTIVITY LOGS
    // -----------------------------------------------------

    async function loadActivities() {
        const tbody = $("#activityTableBody");

        setLoading(tbody, "Loading activity logs...", 4);

        const eventType = $("#activityFilter")?.value || "";

        const params = new URLSearchParams({
            page: state.activityPage,
            per_page: 20
        });

        if (eventType) {
            params.set("event_type", eventType);
        }

        try {
            const data = await apiRequest(
                `/api/admin/activity-logs?${params.toString()}`
            );

            const pagination = data.pagination || {};

            state.activityTotalPages = Math.max(
                Number(pagination.pages) || 1,
                1
            );

            renderActivities(data.activities || []);

            updateText("activityPageNumber", state.activityPage);

            if ($("#activityPaginationInfo")) {
                $("#activityPaginationInfo").textContent =
                    `Showing ${(data.activities || []).length} of ${pagination.total || 0} activities`;
            }

            if ($("#activityPrev")) {
                $("#activityPrev").disabled = state.activityPage <= 1;
            }

            if ($("#activityNext")) {
                $("#activityNext").disabled =
                    state.activityPage >= state.activityTotalPages;
            }

        } catch (error) {
            console.error("Activity logs loading:", error);

            if (tbody) {
                tbody.innerHTML = `
                    <tr><td colspan="4" class="loading-state">
                        ${escapeHTML(error.message)}
                    </td></tr>
                `;
            }

            showToast("Could not load activity logs.", "error");
        }
    }

    function renderActivities(activities) {
        const tbody = $("#activityTableBody");
        if (!tbody) return;

        if (!activities.length) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="4" class="empty-state">
                        No activity logs found.
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = activities.map(activity => `
            <tr>
                <td>
                    <span class="event-label">
                        ${escapeHTML(activity.event_type || "Activity")}
                    </span>
                </td>
                <td>${escapeHTML(activity.description || "—")}</td>
                <td>
                    <div class="user-cell">
                        <strong>${escapeHTML(activity.user?.name || "System")}</strong>
                        <small>${escapeHTML(activity.user?.email || "")}</small>
                    </div>
                </td>
                <td>${escapeHTML(formatDate(activity.created_at))}</td>
            </tr>
        `).join("");
    }

    $("#activityFilter")?.addEventListener("change", () => {
        state.activityPage = 1;
        loadActivities();
    });

    $("#activityPrev")?.addEventListener("click", () => {
        if (state.activityPage > 1) {
            state.activityPage--;
            loadActivities();
        }
    });

    $("#activityNext")?.addEventListener("click", () => {
        if (state.activityPage < state.activityTotalPages) {
            state.activityPage++;
            loadActivities();
        }
    });

    $("#refreshActivities")?.addEventListener("click", loadActivities);

    // -----------------------------------------------------
    // WEBSITE SETTINGS
    // -----------------------------------------------------

    async function loadSettings() {
        const container = $("#settingsList");
        if (!container) return;

        container.innerHTML = `
            <div class="loading-state">Loading settings...</div>
        `;

        try {
            const data = await apiRequest("/api/admin/settings");
            renderSettings(data.settings || []);

        } catch (error) {
            console.error("Settings loading:", error);

            container.innerHTML = `
                <div class="empty-state">
                    ${escapeHTML(error.message)}
                </div>
            `;

            showToast("Could not load website settings.", "error");
        }
    }

    function renderSettings(settings) {
        const container = $("#settingsList");
        if (!container) return;

        if (!settings.length) {
            container.innerHTML = `
                <div class="empty-state">
                    <strong>No settings configured yet.</strong>
                    <p>You can create your first setting below.</p>
                </div>
            `;
        } else {
            container.innerHTML = settings.map((setting, index) => {
                const valueText = JSON.stringify(setting.value, null, 2);

                return `
                    <div class="setting-item"
                         style="padding:18px 0;border-bottom:1px solid rgba(148,163,184,.13);">
                        <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:10px;">
                            <strong>${escapeHTML(setting.key)}</strong>
                            <small style="color:#94A3B8;">
                                Updated: ${escapeHTML(formatDate(setting.updated_at))}
                            </small>
                        </div>

                        <textarea
                            class="setting-value-editor"
                            data-setting-key="${escapeHTML(setting.key)}"
                            rows="3"
                            style="width:100%;padding:12px;border-radius:12px;background:#0B1220;color:#F8FAFC;border:1px solid #26364D;font:13px Manrope, sans-serif;resize:vertical;"
                        >${escapeHTML(valueText)}</textarea>

                        <div style="display:flex;justify-content:flex-end;margin-top:10px;">
                            <button class="primary-btn save-setting-btn"
                                data-setting-key="${escapeHTML(setting.key)}">
                                Save changes
                            </button>
                        </div>
                    </div>
                `;
            }).join("");
        }

        container.insertAdjacentHTML("beforeend", `
            <div class="setting-item"
                 style="padding:22px 0 5px;">
                <h3 style="margin-bottom:14px;">Create a new setting</h3>

                <input
                    id="newSettingKey"
                    type="text"
                    maxlength="120"
                    placeholder="Setting key (e.g. maintenance_mode)"
                    style="width:100%;padding:12px;margin-bottom:10px;border-radius:12px;background:#0B1220;color:#F8FAFC;border:1px solid #26364D;"
                >

                <textarea
                    id="newSettingValue"
                    rows="3"
                    placeholder='Setting value (e.g. true, "Welcome", or {"enabled":true})'
                    style="width:100%;padding:12px;border-radius:12px;background:#0B1220;color:#F8FAFC;border:1px solid #26364D;resize:vertical;"
                ></textarea>

                <div style="display:flex;justify-content:flex-end;margin-top:10px;">
                    <button class="primary-btn" id="createSettingBtn">
                        Create setting
                    </button>
                </div>
            </div>
        `);
    }

    function parseSettingValue(rawValue) {
        const trimmed = rawValue.trim();

        if (!trimmed) {
            throw new Error("Setting value cannot be empty.");
        }

        try {
            return JSON.parse(trimmed);
        } catch {
            return rawValue;
        }
    }

    async function saveSetting(key, rawValue, button) {
        try {
            const value = parseSettingValue(rawValue);

            setButtonLoading(button, true);

            const data = await apiRequest("/api/admin/settings", {
                method: "PUT",
                body: {
                    key,
                    value
                }
            });

            showToast(data.message || "Setting saved successfully.");
            await loadSettings();

        } catch (error) {
            showToast(error.message || "Could not save setting.", "error");
        } finally {
            setButtonLoading(button, false, "Save changes");
        }
    }

    $("#settingsList")?.addEventListener("click", async event => {
        const saveButton = event.target.closest(".save-setting-btn");

        if (saveButton) {
            const key = saveButton.dataset.settingKey;

            const editor = [...$$(".setting-value-editor")].find(
                element => element.dataset.settingKey === key
            );

            if (!editor) return;

            await saveSetting(key, editor.value, saveButton);
            return;
        }

        if (event.target.id === "createSettingBtn") {
            const key = $("#newSettingKey")?.value.trim() || "";
            const value = $("#newSettingValue")?.value || "";

            if (!key) {
                showToast("Please enter a setting key.", "error");
                return;
            }

            await saveSetting(
                key,
                value,
                event.target
            );
        }
    });

    $("#refreshSettings")?.addEventListener("click", loadSettings);

    // -----------------------------------------------------
    // KEYBOARD SUPPORT
    // -----------------------------------------------------

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closeBlockModal();
            closeUnblockModal();
            $("#sidebar")?.classList.remove("mobile-open");
        }
    });

    // -----------------------------------------------------
    // INITIALIZATION
    // -----------------------------------------------------

    async function initializeAdmin() {
        const authorized = await verifyAdminSession();

        if (!authorized) return;

        await loadDashboard();
    }

    initializeAdmin();

})();
