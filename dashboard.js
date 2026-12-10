// ==========================================
// AUTHENTICATION PROTECTION
// ==========================================

const API_BASE_URL = "https://talent-vector.onrender.com";

document.addEventListener("DOMContentLoaded", async () => {
    try {
        const response = await fetch(
            `${API_BASE_URL}/api/auth/me`,
            {
                method: "GET",
                credentials: "include"
            }
        );

        if (!response.ok) {
            window.location.replace("login.html?next=resume-builder.html");
            return;
        }

        const data = await response.json();

        if (!data.success) {
            window.location.replace("login.html?next=resume-builder.html");
            return;
        }

        document.body.style.visibility = "visible";

    } catch (error) {
        console.error("Authentication check failed:", error);
        window.location.replace("login.html?next=resume-builder.html");
    }
});
const resumeFile = document.getElementById("resumeFile");
const dropArea = document.getElementById("dropArea");
const fileInfo = document.getElementById("fileInfo");
const fileName = document.getElementById("fileName");
const fileSize = document.getElementById("fileSize");
const analyzeBtn = document.getElementById("analyzeBtn");
const userName = document.getElementById("userName");

// =====================================================
// SERVER SESSION CHECK
// =====================================================

const TV_API_BASE_URL = "https://talent-vector.onrender.com";

(async function verifyTalentVectorSession() {
    try {
        const response = await fetch(`${TV_API_BASE_URL}/api/auth/me`, {
            method: "GET",
            credentials: "include"
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok || !data.success) {
            localStorage.removeItem("talentVectorLoggedIn");
            window.location.replace("login.html");
            return;
        }

        // Store display-only details; authentication remains in the HttpOnly cookie.
        localStorage.setItem("talentVectorUser", JSON.stringify({
            name: data.user.name,
            email: data.user.email
        }));
        if (userName) userName.textContent = data.user.name || "User";
    } catch (error) {
        console.error("Could not verify Talent Vector session:", error);
        showDashboardMessage(
            "Unable to verify your session. Please check your connection and sign in again.",
            "error"
        );
    }
})();

// =====================================================
// SHOW USER NAME
// =====================================================

let savedUser = null;

try {
    savedUser = JSON.parse(
        localStorage.getItem("talentVectorUser") || "null"
    );
} catch (error) {
    console.warn("Could not read saved user profile:", error);
}

if (savedUser && userName) {
    userName.textContent = savedUser.name || "User";
}

// =====================================================
// DASHBOARD FEEDBACK HELPERS
// =====================================================

function getFeedbackRegion() {
    let region = document.getElementById("dashboardFeedback");

    if (!region) {
        region = document.createElement("div");
        region.id = "dashboardFeedback";
        region.setAttribute("role", "status");
        region.setAttribute("aria-live", "polite");
        region.style.cssText =
            "position:relative;z-index:20;margin:16px 0;";

        const anchor =
            document.getElementById("workspace") ||
            dropArea ||
            document.querySelector("main") ||
            document.body;

        anchor.parentNode.insertBefore(region, anchor.nextSibling);
    }

    return region;
}

function showDashboardMessage(message, type = "info") {
    const region = getFeedbackRegion();

    const styles = {
        info: "background:#eeeee8;color:#38382f;border:1px solid #c9c5b7;",
        success: "background:#edf5e9;color:#315b35;border:1px solid #c8ddc4;",
        error: "background:#fff0ed;color:#963d30;border:1px solid #efc8c0;"
    };

    region.innerHTML = "";

    const notice = document.createElement("div");
    notice.textContent = message;

    notice.style.cssText =
        "padding:13px 16px;border-radius:12px;font:500 13px/1.5 'DM Sans',sans-serif;" +
        (styles[type] || styles.info);

    region.appendChild(notice);

    return notice;
}

function setAnalysisLoading(isLoading) {
    if (!analyzeBtn) return;

    analyzeBtn.disabled = isLoading;

    analyzeBtn.textContent = isLoading
        ? "Analyzing your resume..."
        : "Analyze My Resume";

    analyzeBtn.setAttribute("aria-busy", String(isLoading));

    if (dropArea) {
        dropArea.style.opacity = isLoading ? "0.65" : "1";
        dropArea.style.pointerEvents = isLoading ? "none" : "";
    }
}

// =====================================================
// FILE SELECT
// =====================================================

if (resumeFile) {
    resumeFile.addEventListener("change", function () {
        if (this.files.length > 0) {
            showFile(this.files[0]);
        }
    });
}

// =====================================================
// SHOW FILE
// =====================================================

function showFile(file) {
    const allowedTypes = [
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ];

    if (!allowedTypes.includes(file.type)) {
        resumeFile.value = "";

        if (fileInfo) fileInfo.classList.add("hidden");
        if (analyzeBtn) analyzeBtn.disabled = true;

        showDashboardMessage(
            "That file format is not supported. Please choose a PDF, DOC or DOCX resume.",
            "error"
        );

        return;
    }

    if (fileName) fileName.textContent = file.name;
    if (fileSize) fileSize.textContent = formatFileSize(file.size);
    if (fileInfo) fileInfo.classList.remove("hidden");
    if (analyzeBtn) analyzeBtn.disabled = false;

    showDashboardMessage(
        "Resume selected. You're ready to start your AI analysis.",
        "success"
    );
}

// =====================================================
// FILE SIZE
// =====================================================

function formatFileSize(bytes) {
    if (bytes < 1024) {
        return bytes + " Bytes";
    }

    if (bytes < 1024 * 1024) {
        return (bytes / 1024).toFixed(1) + " KB";
    }

    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

// =====================================================
// REMOVE FILE
// =====================================================

function removeFile() {
    if (resumeFile) resumeFile.value = "";
    if (fileInfo) fileInfo.classList.add("hidden");
    if (analyzeBtn) analyzeBtn.disabled = true;

    showDashboardMessage(
        "Resume removed. Choose another file whenever you're ready.",
        "info"
    );
}

// =====================================================
// DRAG & DROP
// =====================================================

if (dropArea) {
    dropArea.addEventListener("dragover", function (event) {
        event.preventDefault();
        dropArea.classList.add("dragging");
    });

    dropArea.addEventListener("dragleave", function () {
        dropArea.classList.remove("dragging");
    });

    dropArea.addEventListener("drop", function (event) {
        event.preventDefault();
        dropArea.classList.remove("dragging");

        const files = event.dataTransfer.files;

        if (files.length > 0 && resumeFile) {
            resumeFile.files = files;
            showFile(files[0]);
        }
    });
}

// =====================================================
// JOB REQUIREMENTS
// =====================================================

const jobRequirements = {
    "Full Stack Developer": [
        "html", "css", "javascript", "react", "node.js", "sql"
    ],

    "Software Developer": [
        "python", "java", "javascript", "git", "sql",
        "software development"
    ],

    "Frontend Developer": [
        "html", "css", "javascript", "react", "git"
    ],

    "Backend Developer": [
        "python", "java", "node.js", "sql", "apis", "server"
    ],

    "IT Project Manager": [
        "sdlc", "agile", "project management", "jira",
        "user stories", "tasks"
    ],

    "Technical Project Manager": [
        "project management", "saas", "agile", "jira",
        "apis", "server"
    ],

    "IT Manager": [
        "python", "apis", "server", "network infrastructure",
        "project management", "saas"
    ],

    "Technology Manager": [
        "python", "sdlc", "project management", "apis",
        "server", "network infrastructure"
    ],

    "IT Operations Manager": [
        "server", "network infrastructure", "it operations",
        "system administration", "project management", "leadership"
    ],

    "Cloud / Technology Manager": [
        "aws", "azure", "cloud computing", "python",
        "apis", "project management"
    ],

    "IT Business Analyst": [
        "sdlc", "business analysis", "data analysis",
        "user stories", "jira", "requirements"
    ],

    "Product / Business Analyst": [
        "business analysis", "product management",
        "user stories", "product backlog", "epics", "features"
    ]
};

// =====================================================
// NORMALIZE SKILL
// =====================================================

function normalizeSkill(skill) {
    return String(skill).toLowerCase().trim();
}

// =====================================================
// CREATE JOB DETAILS
// SCORE COMES ONLY FROM BACKEND
// =====================================================

function createJobDetails(job, backendMatchedSkills, allResumeSkills) {
    const role = job.role || "";
    const requirements = jobRequirements[role] || [];

    const resumeSkills = (allResumeSkills || [])
        .map(normalizeSkill);

    let matchedSkills = [];

    if (backendMatchedSkills && backendMatchedSkills.length > 0) {
        matchedSkills = backendMatchedSkills.map(normalizeSkill);
    }

    requirements.forEach(skill => {
        const normalized = normalizeSkill(skill);

        if (
            resumeSkills.includes(normalized) &&
            !matchedSkills.includes(normalized)
        ) {
            matchedSkills.push(normalized);
        }
    });

    const missingSkills = requirements.filter(skill => {
        return !matchedSkills.includes(normalizeSkill(skill));
    });

    let percentage = Number(job.match_percentage);

    if (Number.isNaN(percentage)) {
        percentage = 0;
    }

    percentage = Math.round(percentage);
    percentage = Math.min(percentage, 95);

    return {
        role: role,
        percentage: percentage,
        matched: matchedSkills,
        missing: missingSkills,
        matchLevel: job.match_level || "",
        reason: job.reason || ""
    };
}

// =====================================================
// FORMAT SKILL NAME
// =====================================================

function formatSkillName(skill) {
    const names = {
        "html": "HTML",
        "css": "CSS",
        "javascript": "JavaScript",
        "typescript": "TypeScript",
        "node.js": "Node.js",
        "sql": "SQL",
        "python": "Python",
        "java": "Java",
        "git": "Git",
        "github": "GitHub",
        "apis": "APIs",
        "api": "API",
        "server": "Server",
        "aws": "AWS",
        "azure": "Azure",
        "sdlc": "SDLC",
        "agile": "Agile",
        "jira": "Jira",
        "saas": "SaaS",
        "react": "React",
        "project management": "Project Management",
        "network infrastructure": "Network Infrastructure",
        "software development": "Software Development",
        "business analysis": "Business Analysis",
        "data analysis": "Data Analysis",
        "user stories": "User Stories",
        "product management": "Product Management",
        "product backlog": "Product Backlog",
        "system administration": "System Administration",
        "it operations": "IT Operations",
        "leadership": "Leadership",
        "requirements": "Requirements",
        "requirements gathering": "Requirements Gathering",
        "risk management": "Risk Management",
        "stakeholder management": "Stakeholder Management",
        "team management": "Team Management",
        "epics": "Epics",
        "features": "Features",
        "tasks": "Tasks"
    };

    return names[normalizeSkill(skill)] || skill;
}

// =====================================================
// START AI ANALYSIS
// =====================================================

function startAnalysis() {
    if (!resumeFile || !resumeFile.files.length) {
        showDashboardMessage(
            "Please select your resume before starting the analysis.",
            "error"
        );
        return;
    }

    const file = resumeFile.files[0];

    setAnalysisLoading(true);

    showDashboardMessage(
        "Your resume has been uploaded. AI is reviewing your skills, experience and career matches. This may take a little while.",
        "info"
    );

    const formData = new FormData();
    formData.append("resume", file);

    fetch(
        "https://talent-vector.onrender.com/api/upload-resume",
        {
            method: "POST",
            body: formData
        }
    )
    .then(response => {
        if (!response.ok) {
            throw new Error("Server returned an error.");
        }

        return response.json();
    })
    .then(data => {
        if (!data.success) {
            throw new Error(data.message || "Analysis failed.");
        }

        console.log("Talent Vector Analysis:", data.analysis);

        const analysis = data.analysis;

        // =================================================
        // JOB MATCHING
        // =================================================

        const jobMatchingResult =
            document.getElementById("jobMatchingResult");

        const jobMatchingStatus =
            document.getElementById("jobMatchingStatus");

        if (jobMatchingResult) {
            if (
                analysis.job_match_details &&
                analysis.job_match_details.length > 0
            ) {
                jobMatchingResult.innerHTML =
                    analysis.job_match_details.map(job => {
                        const details = createJobDetails(
                            job,
                            job.matched_skills,
                            analysis.skills || []
                        );

                        const matchedHTML = details.matched.length > 0
                            ? details.matched.map(skill => `
                                <span style="
                                    display:inline-block;
                                    background:#e7f7ed;
                                    color:#25834a;
                                    padding:4px 7px;
                                    border-radius:12px;
                                    margin:3px;
                                    font-size:9px;
                                    font-weight:600;
                                ">
                                    ✓ ${formatSkillName(skill)}
                                </span>
                            `).join("")
                            : `
                                <span style="color:#888;font-size:9px;">
                                    No matched skills detected
                                </span>
                            `;

                        const missingHTML = details.missing.length > 0
                            ? details.missing.map(skill => `
                                <span style="
                                    display:inline-block;
                                    background:#ffe5e5;
                                    color:#d33;
                                    padding:4px 7px;
                                    border-radius:12px;
                                    margin:3px;
                                    font-size:9px;
                                    font-weight:600;
                                ">
                                    ! ${formatSkillName(skill)}
                                </span>
                            `).join("")
                            : `
                                <span style="
                                    background:#e7f7ed;
                                    color:#25834a;
                                    padding:4px 8px;
                                    border-radius:20px;
                                    font-size:9px;
                                    font-weight:600;
                                ">
                                    ✓ No major gaps
                                </span>
                            `;

                        const matchLevelHTML = details.matchLevel
                            ? `
                                <div style="
                                    margin-top:5px;
                                    font-size:9px;
                                    color:#7545d9;
                                    font-weight:600;
                                ">
                                    ${details.matchLevel}
                                </div>
                            `
                            : "";

                        const reasonText = details.reason ||
                            `Your resume has a ${details.percentage}% alignment with this role.`;

                        return `
                            <div style="
                                margin-bottom:20px;
                                padding-bottom:16px;
                                border-bottom:1px solid #eeeeee;
                            ">
                                <div style="
                                    display:flex;
                                    justify-content:space-between;
                                    align-items:center;
                                    gap:8px;
                                ">
                                    <strong style="
                                        font-size:12px;
                                        color:#292b50;
                                    ">
                                        ${details.role}
                                    </strong>

                                    <span style="
                                        background:#eee7ff;
                                        color:#7545d9;
                                        padding:5px 9px;
                                        border-radius:20px;
                                        font-size:9px;
                                        font-weight:bold;
                                        white-space:nowrap;
                                    ">
                                        ${details.percentage}% Match
                                    </span>
                                </div>

                                ${matchLevelHTML}

                                <div style="
                                    margin-top:8px;
                                    height:6px;
                                    background:#eeeeee;
                                    border-radius:10px;
                                    overflow:hidden;
                                ">
                                    <div style="
                                        width:${details.percentage}%;
                                        height:100%;
                                        background:linear-gradient(90deg,#7036ff,#a337ef);
                                        border-radius:10px;
                                    "></div>
                                </div>

                                <div style="margin-top:10px;">
                                    <strong style="
                                        display:block;
                                        font-size:9px;
                                        color:#25834a;
                                        margin-bottom:4px;
                                    ">
                                        ✓ Matched Skills
                                    </strong>
                                    ${matchedHTML}
                                </div>

                                <div style="margin-top:8px;">
                                    <strong style="
                                        display:block;
                                        font-size:9px;
                                        color:#d33;
                                        margin-bottom:4px;
                                    ">
                                        ! Missing Skills
                                    </strong>
                                    ${missingHTML}
                                </div>

                                <div style="
                                    margin-top:10px;
                                    background:#f8f6ff;
                                    padding:8px;
                                    border-radius:8px;
                                ">
                                    <strong style="
                                        font-size:9px;
                                        color:#7545d9;
                                    ">
                                        💡 Why this job?
                                    </strong>

                                    <p style="
                                        margin-top:4px;
                                        font-size:9px;
                                        color:#777;
                                        line-height:1.5;
                                    ">
                                        ${reasonText}
                                    </p>
                                </div>
                            </div>
                        `;
                    }).join("");
            } else {
                jobMatchingResult.innerHTML = `
                    <div style="
                        padding:10px;
                        color:#777;
                        font-size:12px;
                    ">
                        No matching jobs detected yet.
                    </div>
                `;
            }
        }

        if (jobMatchingStatus) {
            jobMatchingStatus.textContent =
                "AI match analysis complete";
        }

        // =================================================
        // SKILL GAP
        // =================================================

        const skillGapResult =
            document.getElementById("skillGapResult");

        const skillGapStatus =
            document.getElementById("skillGapStatus");

        if (skillGapResult) {
            if (
                analysis.skill_gap_details &&
                analysis.skill_gap_details.length > 0
            ) {
                skillGapResult.innerHTML =
                    analysis.skill_gap_details.map(item => {
                        let priorityBackground = "#eee7ff";
                        let priorityColor = "#7545d9";

                        if (item.priority === "High") {
                            priorityBackground = "#ffe5e5";
                            priorityColor = "#d33";
                        } else if (item.priority === "Medium") {
                            priorityBackground = "#fff2d6";
                            priorityColor = "#b87900";
                        } else if (item.priority === "Low") {
                            priorityBackground = "#e7f7ed";
                            priorityColor = "#25834a";
                        }

                        return `
                            <div style="
                                margin-bottom:18px;
                                padding-bottom:14px;
                                border-bottom:1px solid #eeeeee;
                            ">
                                <div style="
                                    display:flex;
                                    justify-content:space-between;
                                    align-items:center;
                                    gap:8px;
                                ">
                                    <strong style="
                                        font-size:12px;
                                        color:#292b50;
                                    ">
                                        ${item.skill}
                                    </strong>

                                    <span style="
                                        margin:0;
                                        padding:4px 8px;
                                        border-radius:20px;
                                        background:${priorityBackground};
                                        color:${priorityColor};
                                        font-size:9px;
                                        font-weight:bold;
                                    ">
                                        ${item.priority} Priority
                                    </span>
                                </div>
                            </div>
                        `;
                    }).join("");
            } else {
                skillGapResult.innerHTML = `
                    <strong>🎉 Excellent!</strong>
                    <br><br>
                    No major skill gaps detected.
                `;
            }
        }

        if (skillGapStatus) {
            skillGapStatus.textContent =
                "Priority-based skill analysis";
        }

        // =================================================
        // LEARNING ROADMAP
        // =================================================

        const learningRoadmapResult =
            document.getElementById("learningRoadmapResult");

        const learningRoadmapStatus =
            document.getElementById("learningRoadmapStatus");

        if (learningRoadmapResult) {
            if (
                analysis.learning_roadmap &&
                analysis.learning_roadmap.length > 0
            ) {
                learningRoadmapResult.innerHTML =
                    analysis.learning_roadmap.map(step => `
                        <div style="
                            margin-bottom:8px;
                            padding:7px 9px;
                            background:#f8f6ff;
                            border-radius:7px;
                            font-size:10px;
                            line-height:1.4;
                            color:#555;
                        ">
                            ${step}
                        </div>
                    `).join("");
            } else {
                learningRoadmapResult.textContent =
                    "No roadmap available yet.";
            }
        }

        if (learningRoadmapStatus) {
            learningRoadmapStatus.textContent =
                "Roadmap generated";
        }

        // =================================================
        // CAREER PROFILE
        // =================================================

        const careerProfileResult =
            document.getElementById("careerProfileResult");

        const careerProfileStatus =
            document.getElementById("careerProfileStatus");

        if (careerProfileResult) {
            const profile = analysis.career_profile;

            if (profile) {
                const roles =
                    profile.recommended_roles &&
                    profile.recommended_roles.length > 0
                        ? profile.recommended_roles.join(", ")
                        : "No roles detected yet.";

                const strengths =
                    profile.strengths &&
                    profile.strengths.length > 0
                        ? profile.strengths.join(", ")
                        : "No strengths detected yet.";

                careerProfileResult.innerHTML =
                    "<strong>Role:</strong> " +
                    (profile.primary_role || "Not detected") +
                    "<br><br>" +
                    "<strong>Experience:</strong> " +
                    (profile.experience || "Not detected") +
                    "<br><br>" +
                    "<strong>Strengths:</strong> " +
                    strengths +
                    "<br><br>" +
                    "<strong>Recommended Roles:</strong> " +
                    roles;
            } else {
                careerProfileResult.textContent =
                    "Career profile could not be generated.";
            }
        }

        if (careerProfileStatus) {
            careerProfileStatus.textContent =
                "AI profile generated";
        }

        // =================================================
        // SAVE ANALYSIS
        // =================================================

        localStorage.setItem("resumeUploaded", "true");

        localStorage.setItem(
            "resumeAnalysis",
            JSON.stringify(data.analysis)
        );

        // =================================================
        // SUCCESS MESSAGE
        // =================================================

        const detectedSkills =
            (data.analysis.skills || []).length;

        showDashboardMessage(
            "Analysis complete! Your career insights are ready. " +
            detectedSkills +
            " skill(s) detected. Review your job matches, skill gaps and learning roadmap below.",
            "success"
        );

        const resultsSection =
            document.getElementById("career-analysis") ||
            document.getElementById("career-tools");

        if (resultsSection) {
            resultsSection.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        }

        setAnalysisLoading(false);
    })
    .catch(error => {
        console.error("Talent Vector Error:", error);

        showDashboardMessage(
            "We couldn't complete the analysis. " +
            (error.message || "Please check your connection and try again."),
            "error"
        );

        setAnalysisLoading(false);
    });
}

// =====================================================
// LOGOUT
// =====================================================

async function logout() {
    try {
        await fetch(`${TV_API_BASE_URL}/api/auth/logout`, {
            method: "POST",
            credentials: "include"
        });
    } catch (error) {
        console.warn("Server logout request could not be completed:", error);
    }
    localStorage.removeItem("talentVectorLoggedIn");
    localStorage.removeItem("talentVectorUser");
    window.location.href = "login.html";
}
