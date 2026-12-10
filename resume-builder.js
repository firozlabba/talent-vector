// ==========================================
// TALENT VECTOR - RESUME BUILDER
// Text-Based PDF Version
// ==========================================
// ==========================================
// AUTHENTICATION PROTECTION
// ==========================================

const API_BASE_URL = "https://talent-vector.onrender.com";

document.addEventListener("DOMContentLoaded", async () => {
    document.body.style.visibility = "hidden";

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

// ------------------------------------------
// GET VALUE
// ------------------------------------------
function getValue(id) {
    const element = document.getElementById(id);
    return element ? element.value.trim() : "";
}


// ------------------------------------------
// ESCAPE HTML
// ------------------------------------------
function escapeHTML(value) {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}


// ------------------------------------------
// GENERATE RESUME PREVIEW
// ------------------------------------------
function generateResume() {

    const fullName = getValue("fullName");
    const jobTitle = getValue("jobTitle");

    if (!fullName) {
        alert("Please enter your full name.");
        return;
    }

    if (!jobTitle) {
        alert("Please enter your job title.");
        return;
    }


    const email = getValue("email");
    const phone = getValue("phone");
    const location = getValue("location");
    const linkedin = getValue("linkedin");
    const github = getValue("github");

    const summary = getValue("summary");

    const degree = getValue("degree");
    const college = getValue("college");
    const educationYear = getValue("educationYear");
    const grade = getValue("grade");

    const experienceRole = getValue("experienceRole");
    const company = getValue("company");
    const experienceDuration = getValue("experienceDuration");
    const experienceDescription = getValue("experienceDescription");

    const skills = getValue("skills");

    const projectName = getValue("projectName");
    const projectTech = getValue("projectTech");
    const projectDescription = getValue("projectDescription");

    const certificateName = getValue("certificateName");
    const certificateOrganization = getValue("certificateOrganization");


    // --------------------------------------
    // CONTACT INFORMATION
    // --------------------------------------

    let contactHTML = "";

    if (email) {
        contactHTML += `<span>${escapeHTML(email)}</span>`;
    }

    if (phone) {
        contactHTML += `<span>${escapeHTML(phone)}</span>`;
    }

    if (location) {
        contactHTML += `<span>${escapeHTML(location)}</span>`;
    }

    if (linkedin) {
        contactHTML += `<span>${escapeHTML(linkedin)}</span>`;
    }

    if (github) {
        contactHTML += `<span>${escapeHTML(github)}</span>`;
    }


    // --------------------------------------
    // SUMMARY
    // --------------------------------------

    let summaryHTML = "";

    if (summary) {
        summaryHTML = `
            <section class="resume-section">
                <h3>PROFESSIONAL SUMMARY</h3>
                <p>${escapeHTML(summary).replace(/\n/g, "<br>")}</p>
            </section>
        `;
    }


    // --------------------------------------
    // EXPERIENCE
    // --------------------------------------

    let experienceHTML = "";

    if (
        experienceRole ||
        company ||
        experienceDuration ||
        experienceDescription
    ) {

        experienceHTML = `
            <section class="resume-section">

                <h3>EXPERIENCE</h3>

                <div class="resume-item">

                    ${
                        experienceRole
                            ? `<h4>${escapeHTML(experienceRole)}</h4>`
                            : ""
                    }

                    ${
                        company
                            ? `<div class="resume-company">${escapeHTML(company)}</div>`
                            : ""
                    }

                    ${
                        experienceDuration
                            ? `<div class="resume-duration">${escapeHTML(experienceDuration)}</div>`
                            : ""
                    }

                    ${
                        experienceDescription
                            ? `<p>${escapeHTML(experienceDescription).replace(/\n/g, "<br>")}</p>`
                            : ""
                    }

                </div>

            </section>
        `;
    }


    // --------------------------------------
    // EDUCATION
    // --------------------------------------

    let educationHTML = "";

    if (
        degree ||
        college ||
        educationYear ||
        grade
    ) {

        educationHTML = `
            <section class="resume-section">

                <h3>EDUCATION</h3>

                <div class="resume-item">

                    ${
                        degree
                            ? `<h4>${escapeHTML(degree)}</h4>`
                            : ""
                    }

                    ${
                        college
                            ? `<div class="resume-company">${escapeHTML(college)}</div>`
                            : ""
                    }

                    ${
                        educationYear
                            ? `<div class="resume-duration">${escapeHTML(educationYear)}</div>`
                            : ""
                    }

                    ${
                        grade
                            ? `<div class="resume-grade">${escapeHTML(grade)}</div>`
                            : ""
                    }

                </div>

            </section>
        `;
    }


    // --------------------------------------
    // SKILLS
    // --------------------------------------

    let skillsHTML = "";

    if (skills) {

        const skillList = skills
            .split(",")
            .map(skill => skill.trim())
            .filter(skill => skill !== "");

        skillsHTML = `
            <section class="resume-section">

                <h3>SKILLS</h3>

                <div class="resume-skills">

                    ${skillList
                        .map(
                            skill =>
                                `<span>${escapeHTML(skill)}</span>`
                        )
                        .join("")}

                </div>

            </section>
        `;
    }


    // --------------------------------------
    // PROJECT
    // --------------------------------------

    let projectHTML = "";

    if (
        projectName ||
        projectTech ||
        projectDescription
    ) {

        projectHTML = `
            <section class="resume-section">

                <h3>PROJECTS</h3>

                <div class="resume-item">

                    ${
                        projectName
                            ? `<h4>${escapeHTML(projectName)}</h4>`
                            : ""
                    }

                    ${
                        projectTech
                            ? `<div class="resume-company">${escapeHTML(projectTech)}</div>`
                            : ""
                    }

                    ${
                        projectDescription
                            ? `<p>${escapeHTML(projectDescription).replace(/\n/g, "<br>")}</p>`
                            : ""
                    }

                </div>

            </section>
        `;
    }


    // --------------------------------------
    // CERTIFICATION
    // --------------------------------------

    let certificationHTML = "";

    if (
        certificateName ||
        certificateOrganization
    ) {

        certificationHTML = `
            <section class="resume-section">

                <h3>CERTIFICATIONS</h3>

                <div class="resume-item">

                    ${
                        certificateName
                            ? `<h4>${escapeHTML(certificateName)}</h4>`
                            : ""
                    }

                    ${
                        certificateOrganization
                            ? `<div class="resume-company">${escapeHTML(certificateOrganization)}</div>`
                            : ""
                    }

                </div>

            </section>
        `;
    }


    // --------------------------------------
    // FINAL RESUME HTML
    // --------------------------------------

    const resumeHTML = `

        <div class="resume-paper">

            <header class="resume-header">

                <h1>${escapeHTML(fullName)}</h1>

                <div class="resume-title">
                    ${escapeHTML(jobTitle)}
                </div>

                <div class="resume-contact">
                    ${contactHTML}
                </div>

            </header>

            ${summaryHTML}

            ${experienceHTML}

            ${educationHTML}

            ${skillsHTML}

            ${projectHTML}

            ${certificationHTML}

        </div>

    `;


    const preview = document.getElementById("resumePreview");

    if (preview) {
        preview.innerHTML = resumeHTML;
    }


    // --------------------------------------
    // SHOW DOWNLOAD AREA
    // --------------------------------------

    const downloadArea = document.getElementById("downloadArea");

    if (downloadArea) {
        downloadArea.style.display = "block";
    }


    // --------------------------------------
    // SAVE DATA
    // --------------------------------------

    const resumeData = {

        fullName,
        jobTitle,

        email,
        phone,
        location,
        linkedin,
        github,

        summary,

        degree,
        college,
        educationYear,
        grade,

        experienceRole,
        company,
        experienceDuration,
        experienceDescription,

        skills,

        projectName,
        projectTech,
        projectDescription,

        certificateName,
        certificateOrganization

    };


    localStorage.setItem(
        "talentVectorResume",
        JSON.stringify(resumeData)
    );


    // --------------------------------------
    // SCROLL TO PREVIEW
    // --------------------------------------

    setTimeout(() => {

        if (preview) {

            preview.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });

        }

    }, 200);
}



// ==========================================
// EDIT RESUME
// ==========================================

function editResume() {

    const formSection = document.querySelector(".builder-layout");

    if (formSection) {

        formSection.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

    }

}



// ==========================================
// LOAD jsPDF
// ==========================================

function loadJsPDF() {

    return new Promise((resolve, reject) => {

        // Already loaded
        if (
            window.jspdf &&
            window.jspdf.jsPDF
        ) {
            resolve(window.jspdf.jsPDF);
            return;
        }


        // Create script
        const script = document.createElement("script");

        script.src =
            "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";

        script.onload = () => {

            if (
                window.jspdf &&
                window.jspdf.jsPDF
            ) {
                resolve(window.jspdf.jsPDF);
            } else {
                reject(
                    new Error("jsPDF could not be loaded.")
                );
            }

        };


        script.onerror = () => {

            reject(
                new Error("Failed to load jsPDF.")
            );

        };


        document.head.appendChild(script);

    });

}



// ==========================================
// DOWNLOAD TEXT-BASED PDF
// ==========================================

async function downloadPDF() {

    const name = getValue("fullName");

    if (!name) {

        alert(
            "Please generate your resume first."
        );

        return;

    }


    try {

        const jsPDF = await loadJsPDF();


        // ----------------------------------
        // CREATE PDF
        // ----------------------------------

        const doc = new jsPDF({

            orientation: "portrait",

            unit: "mm",

            format: "a4"

        });


        // ----------------------------------
        // PAGE SETTINGS
        // ----------------------------------

        const pageWidth = 210;

        const pageHeight = 297;

        const margin = 18;

        const contentWidth =
            pageWidth - margin * 2;


        let y = 20;


        // ----------------------------------
        // HELPER: PAGE CHECK
        // ----------------------------------

        function checkPage(requiredHeight = 8) {

            if (
                y + requiredHeight >
                pageHeight - 15
            ) {

                doc.addPage();

                y = 20;

            }

        }


        // ----------------------------------
        // HELPER: WRAP TEXT
        // ----------------------------------

        function addWrappedText(
            text,
            x,
            yPosition,
            maxWidth,
            fontSize = 10,
            lineHeight = 5
        ) {

            if (!text) {
                return yPosition;
            }


            doc.setFontSize(fontSize);

            doc.setFont(
                "helvetica",
                "normal"
            );


            const lines =
                doc.splitTextToSize(
                    String(text),
                    maxWidth
                );


            for (const line of lines) {

                checkPage(lineHeight);

                doc.text(
                    line,
                    x,
                    yPosition
                );

                yPosition += lineHeight;

            }


            return yPosition;

        }



        // ----------------------------------
        // HELPER: SECTION TITLE
        // ----------------------------------

        function addSectionTitle(title) {

            checkPage(15);


            y += 5;


            doc.setFont(
                "helvetica",
                "bold"
            );

            doc.setFontSize(11);

            doc.text(
                title.toUpperCase(),
                margin,
                y
            );


            y += 2;


            doc.setLineWidth(0.3);

            doc.line(
                margin,
                y,
                pageWidth - margin,
                y
            );


            y += 7;

        }



        // ----------------------------------
        // NAME
        // ----------------------------------

        doc.setFont(
            "helvetica",
            "bold"
        );

        doc.setFontSize(23);

        doc.text(
            name,
            margin,
            y
        );


        y += 8;



        // ----------------------------------
        // JOB TITLE
        // ----------------------------------

        const jobTitle =
            getValue("jobTitle");

        if (jobTitle) {

            doc.setFont(
                "helvetica",
                "bold"
            );

            doc.setFontSize(11);

            doc.text(
                jobTitle,
                margin,
                y
            );

            y += 6;

        }



        // ----------------------------------
        // CONTACT
        // ----------------------------------

        const contactParts = [];


        const email =
            getValue("email");

        const phone =
            getValue("phone");

        const location =
            getValue("location");

        const linkedin =
            getValue("linkedin");

        const github =
            getValue("github");


        if (email) {
            contactParts.push(email);
        }

        if (phone) {
            contactParts.push(phone);
        }

        if (location) {
            contactParts.push(location);
        }

        if (linkedin) {
            contactParts.push(linkedin);
        }

        if (github) {
            contactParts.push(github);
        }


        if (contactParts.length > 0) {

            doc.setFont(
                "helvetica",
                "normal"
            );

            doc.setFontSize(8.5);


            const contactText =
                contactParts.join("  |  ");


            y = addWrappedText(
                contactText,
                margin,
                y,
                contentWidth,
                8.5,
                4
            );

        }



        // ----------------------------------
        // HEADER LINE
        // ----------------------------------

        y += 3;

        doc.setLineWidth(0.7);

        doc.line(
            margin,
            y,
            pageWidth - margin,
            y
        );


        y += 4;



        // ==================================
        // PROFESSIONAL SUMMARY
        // ==================================

        const summary =
            getValue("summary");


        if (summary) {

            addSectionTitle(
                "Professional Summary"
            );


            y = addWrappedText(
                summary,
                margin,
                y,
                contentWidth,
                9.5,
                5
            );

        }



        // ==================================
        // EXPERIENCE
        // ==================================

        const experienceRole =
            getValue("experienceRole");

        const company =
            getValue("company");

        const experienceDuration =
            getValue("experienceDuration");

        const experienceDescription =
            getValue(
                "experienceDescription"
            );


        if (
            experienceRole ||
            company ||
            experienceDuration ||
            experienceDescription
        ) {

            addSectionTitle(
                "Experience"
            );


            if (experienceRole) {

                checkPage(8);

                doc.setFont(
                    "helvetica",
                    "bold"
                );

                doc.setFontSize(10);

                doc.text(
                    experienceRole,
                    margin,
                    y
                );

                y += 5;

            }


            if (company) {

                checkPage(6);

                doc.setFont(
                    "helvetica",
                    "normal"
                );

                doc.setFontSize(9);

                doc.text(
                    company,
                    margin,
                    y
                );

                y += 5;

            }


            if (experienceDuration) {

                checkPage(6);

                doc.setFont(
                    "helvetica",
                    "italic"
                );

                doc.setFontSize(8.5);

                doc.text(
                    experienceDuration,
                    margin,
                    y
                );

                y += 5;

            }


            if (experienceDescription) {

                y = addWrappedText(
                    experienceDescription,
                    margin,
                    y,
                    contentWidth,
                    9,
                    5
                );

            }

        }



        // ==================================
        // EDUCATION
        // ==================================

        const degree =
            getValue("degree");

        const college =
            getValue("college");

        const educationYear =
            getValue("educationYear");

        const grade =
            getValue("grade");


        if (
            degree ||
            college ||
            educationYear ||
            grade
        ) {

            addSectionTitle(
                "Education"
            );


            if (degree) {

                checkPage(7);

                doc.setFont(
                    "helvetica",
                    "bold"
                );

                doc.setFontSize(10);

                doc.text(
                    degree,
                    margin,
                    y
                );

                y += 5;

            }


            if (college) {

                checkPage(6);

                doc.setFont(
                    "helvetica",
                    "normal"
                );

                doc.setFontSize(9);

                doc.text(
                    college,
                    margin,
                    y
                );

                y += 5;

            }


            if (educationYear) {

                checkPage(6);

                doc.setFontSize(8.5);

                doc.text(
                    educationYear,
                    margin,
                    y
                );

                y += 5;

            }


            if (grade) {

                checkPage(6);

                doc.setFontSize(8.5);

                doc.text(
                    grade,
                    margin,
                    y
                );

                y += 5;

            }

        }



        // ==================================
        // SKILLS
        // ==================================

        const skills =
            getValue("skills");


        if (skills) {

            addSectionTitle(
                "Skills"
            );


            const skillList =
                skills
                    .split(",")
                    .map(
                        skill =>
                            skill.trim()
                    )
                    .filter(
                        skill =>
                            skill !== ""
                    );


            doc.setFont(
                "helvetica",
                "normal"
            );

            doc.setFontSize(9);


            const skillText =
                skillList.join("  •  ");


            y = addWrappedText(
                skillText,
                margin,
                y,
                contentWidth,
                9,
                5
            );

        }



        // ==================================
        // PROJECT
        // ==================================

        const projectName =
            getValue("projectName");

        const projectTech =
            getValue("projectTech");

        const projectDescription =
            getValue(
                "projectDescription"
            );


        if (
            projectName ||
            projectTech ||
            projectDescription
        ) {

            addSectionTitle(
                "Projects"
            );


            if (projectName) {

                checkPage(7);

                doc.setFont(
                    "helvetica",
                    "bold"
                );

                doc.setFontSize(10);

                doc.text(
                    projectName,
                    margin,
                    y
                );

                y += 5;

            }


            if (projectTech) {

                checkPage(6);

                doc.setFont(
                    "helvetica",
                    "normal"
                );

                doc.setFontSize(9);

                doc.text(
                    projectTech,
                    margin,
                    y
                );

                y += 5;

            }


            if (projectDescription) {

                y = addWrappedText(
                    projectDescription,
                    margin,
                    y,
                    contentWidth,
                    9,
                    5
                );

            }

        }



        // ==================================
        // CERTIFICATIONS
        // ==================================

        const certificateName =
            getValue(
                "certificateName"
            );

        const certificateOrganization =
            getValue(
                "certificateOrganization"
            );


        if (
            certificateName ||
            certificateOrganization
        ) {

            addSectionTitle(
                "Certifications"
            );


            if (certificateName) {

                checkPage(7);

                doc.setFont(
                    "helvetica",
                    "bold"
                );

                doc.setFontSize(10);

                doc.text(
                    certificateName,
                    margin,
                    y
                );

                y += 5;

            }


            if (certificateOrganization) {

                checkPage(6);

                doc.setFont(
                    "helvetica",
                    "normal"
                );

                doc.setFontSize(9);

                doc.text(
                    certificateOrganization,
                    margin,
                    y
                );

                y += 5;

            }

        }



        // ==================================
        // FOOTER
        // ==================================

        const totalPages =
            doc.getNumberOfPages();


        for (
            let page = 1;
            page <= totalPages;
            page++
        ) {

            doc.setPage(page);


            doc.setFont(
                "helvetica",
                "normal"
            );

            doc.setFontSize(7);


            doc.text(
                `Talent Vector • Resume`,
                margin,
                pageHeight - 8
            );


            doc.text(
                `Page ${page} of ${totalPages}`,
                pageWidth - margin,
                pageHeight - 8,
                {
                    align: "right"
                }
            );

        }



        // ==================================
        // SAVE PDF
        // ==================================

        const safeName =
            name
                .replace(
                    /[^a-zA-Z0-9\s-_]/g,
                    ""
                )
                .trim()
                .replace(
                    /\s+/g,
                    "-"
                );


        const filename =
            `${safeName || "Resume"}-Resume.pdf`;


        doc.save(filename);


        console.log(
            "Text-based PDF generated successfully."
        );


    } catch (error) {

        console.error(
            "PDF generation error:",
            error
        );


        alert(
            "PDF generate cheyyan pattiyilla. Please try again."
        );

    }

}



// ==========================================
// LOAD SAVED RESUME
// ==========================================

document.addEventListener(
    "DOMContentLoaded",
    () => {

        const savedResume =
            localStorage.getItem(
                "talentVectorResume"
            );


        if (!savedResume) {
            return;
        }


        try {

            const data =
                JSON.parse(savedResume);


            Object.keys(data).forEach(
                key => {

                    const element =
                        document.getElementById(
                            key
                        );


                    if (element) {

                        element.value =
                            data[key] || "";

                    }

                }
            );


        } catch (error) {

            console.error(
                "Saved resume loading error:",
                error
            );

        }

    }
);