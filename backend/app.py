from functools import wraps
from flask import Flask, request, jsonify, session
from flask_cors import CORS
from sqlalchemy import text
from sqlalchemy.engine import make_url
import ssl
from database import db, init_database

from PyPDF2 import PdfReader
try:
    import fitz
except Exception:
    fitz = None
from docx import Document

import os
import re
import json
import secrets
import uuid
from werkzeug.utils import secure_filename
from datetime import datetime, timedelta, timezone
from werkzeug.security import generate_password_hash, check_password_hash

from dotenv import load_dotenv
from google import genai


# =========================================================
# APP SETUP
# =========================================================

load_dotenv(
    os.path.join(
        os.path.dirname(__file__),
        ".env"
    ),
    override=True
)

app = Flask(__name__)

# Browser session security. Set SECRET_KEY in Render and local backend/.env.
app.config["SECRET_KEY"] = os.getenv("SECRET_KEY") or secrets.token_hex(32)

app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SECURE"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "None"
app.config["SESSION_COOKIE_DOMAIN"] = None

app.config["PERMANENT_SESSION_LIFETIME"] = timedelta(days=7)
app.config["SESSION_REFRESH_EACH_REQUEST"] = True

_frontend_origins = [
    "https://talentvector.netlify.app",
    "http://localhost:5500",
    "http://127.0.0.1:5500",
    "http://localhost:5501",
    "http://127.0.0.1:5501",
]
_extra_origin = os.getenv("FRONTEND_ORIGIN", "").strip().rstrip("/")
if _extra_origin:
    _frontend_origins.append(_extra_origin)

CORS(
    app,
    origins=list(dict.fromkeys(_frontend_origins)),
    supports_credentials=True,
    allow_headers=["Content-Type"],
    methods=["GET", "POST", "OPTIONS"],
)

# =========================================================
# =========================================================
# POSTGRESQL DATABASE FOUNDATION
# =========================================================


database_url = os.getenv("DATABASE_URL", "").strip()
DATABASE_CONFIGURED = bool(database_url)

if DATABASE_CONFIGURED:
    if database_url.startswith("postgres://"):
        database_url = database_url.replace(
            "postgres://", "postgresql://", 1
        )

    if database_url.startswith("postgresql://"):
        database_url = database_url.replace(
            "postgresql://", "postgresql+pg8000://", 1
        )

    parsed_url = make_url(database_url)
    query_params = dict(parsed_url.query)
    query_params.pop("sslmode", None)
    database_url = parsed_url.set(query=query_params)

    engine_options = {
        "pool_pre_ping": True
    }

    # SSL is enabled by default for local development.
    # Render internal PostgreSQL connections do not require SSL.
    database_ssl = os.getenv("DATABASE_SSL", "true").lower()

    if database_ssl in ("true", "1", "yes"):
        engine_options["connect_args"] = {
            "ssl_context": ssl.create_default_context()
        }

    app.config["SQLALCHEMY_ENGINE_OPTIONS"] = engine_options

else:
    app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {
        "pool_pre_ping": True
    }

app.config["SQLALCHEMY_DATABASE_URI"] = (
    database_url or "sqlite:///talent_vector_dev.db"
)
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

db.init_app(app)


app.config["SQLALCHEMY_DATABASE_URI"] = (
    database_url or "sqlite:///talent_vector_dev.db"
)
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

db.init_app(app)

# Import model declarations before creating the initial tables.
from database import (  # noqa: E402
    User, Resume, ResumeAnalysis, JobMatch, ActivityLog,
    Feedback, WebsiteSetting, AdminSession
)

if DATABASE_CONFIGURED:
    with app.app_context():
        init_database()


# =========================================================
# GEMINI AI SETUP
# =========================================================

GEMINI_API_KEY = os.getenv(
    "GEMINI_API_KEY"
)

if GEMINI_API_KEY:

    gemini_client = genai.Client(
        api_key=GEMINI_API_KEY,
        http_options={
            "timeout": 15000
        }
    )

else:

    gemini_client = None


# =========================================================
# UPLOAD FOLDER
# =========================================================

UPLOAD_FOLDER = "uploads"

os.makedirs(
    UPLOAD_FOLDER,
    exist_ok=True
)

app.config["UPLOAD_FOLDER"] = UPLOAD_FOLDER


# =========================================================
# ALLOWED FILES
# =========================================================

ALLOWED_EXTENSIONS = {
    "pdf",
    "doc",
    "docx"
}


def allowed_file(filename):

    return (
        "."
        in filename
        and
        filename.rsplit(".", 1)[1].lower()
        in ALLOWED_EXTENSIONS
    )


# =========================================================
# PDF TEXT EXTRACTION
# =========================================================

def extract_pdf_text(file_path):

    text = ""

    # -----------------------------------------------------
    # METHOD 1: PyPDF2
    # -----------------------------------------------------

    try:

        reader = PdfReader(
            file_path
        )

        for page in reader.pages:

            try:

                page_text = page.extract_text()

                if page_text:

                    text += (
                        page_text
                        +
                        "\n"
                    )

            except Exception as error:

                print(
                    "PyPDF2 page extraction error:",
                    repr(error)
                )

    except Exception as error:

        print(
            "PyPDF2 PDF extraction error:",
            repr(error)
        )


    # -----------------------------------------------------
    # METHOD 2: PyMuPDF FALLBACK
    # -----------------------------------------------------

    if len(text.strip()) < 50 and fitz is not None:

        print(
            "PyPDF2 extracted little/no text."
        )

        print(
            "Trying PyMuPDF..."
        )

        fitz_text = ""

        try:

            pdf_document = fitz.open(
                file_path
            )

            for page in pdf_document:

                try:

                    page_text = page.get_text(
                        "text"
                    )

                    if page_text:

                        fitz_text += (
                            page_text
                            +
                            "\n"
                        )

                except Exception as error:

                    print(
                        "PyMuPDF page extraction error:",
                        repr(error)
                    )

            pdf_document.close()

        except Exception as error:

            print(
                "PyMuPDF extraction error:",
                repr(error)
            )

        if len(
            fitz_text.strip()
        ) > len(
            text.strip()
        ):

            text = fitz_text


    # -----------------------------------------------------
    # CLEAN TEXT
    # -----------------------------------------------------

    text = text.replace(
        "\x00",
        " "
    )

    text = re.sub(
        r"\n{3,}",
        "\n\n",
        text
    )

    text = re.sub(
        r"[ \t]{2,}",
        " ",
        text
    )

    return text.strip()


# =========================================================
# DOCX TEXT EXTRACTION
# =========================================================

def extract_docx_text(file_path):

    document = Document(
        file_path
    )

    text = ""

    for paragraph in document.paragraphs:

        if paragraph.text.strip():

            text += (
                paragraph.text
                +
                "\n"
            )

    return text


# =========================================================
# RESUME TEXT EXTRACTION
# =========================================================

def extract_resume_text(file_path):

    extension = (
        file_path
        .rsplit(".", 1)[1]
        .lower()
    )

    if extension == "pdf":

        return extract_pdf_text(
            file_path
        )

    elif extension == "docx":

        return extract_docx_text(
            file_path
        )

    elif extension == "doc":

        return (
            "DOC format detected. "
            "Please use DOCX for best text extraction."
        )

    return ""


# =========================================================
# SKILL DETECTION
# =========================================================

def detect_skills(text):

    skills_database = [

        # PROGRAMMING
        "Python",
        "Java",
        "JavaScript",
        "TypeScript",
        "C++",
        "C",
        "C#",
        "PHP",
        "Go",
        "Ruby",

        # WEB
        "HTML",
        "CSS",
        "React",
        "Angular",
        "Vue",
        "Node.js",
        "Express",
        "Next.js",

        # DATABASE
        "SQL",
        "MySQL",
        "PostgreSQL",
        "MongoDB",
        "Oracle",
        "Redis",

        # AI / ML
        "Machine Learning",
        "Deep Learning",
        "Artificial Intelligence",
        "NLP",
        "Data Science",
        "TensorFlow",
        "PyTorch",

        # ANALYTICS
        "Excel",
        "Power BI",
        "Tableau",
        "Data Analysis",

        # CLOUD
        "AWS",
        "Azure",
        "Google Cloud",
        "Cloud Computing",

        # TOOLS
        "Git",
        "GitHub",
        "Docker",
        "Kubernetes",
        "Jira",

        # IT / MANAGEMENT
        "SDLC",
        "Agile",
        "Lean",
        "APIs",
        "API",
        "Server",
        "Network Infrastructure",
        "Project Management",
        "Business Analysis",
        "Product Management",
        "User Stories",
        "Product Backlog",
        "Epics",
        "Features",
        "Tasks",
        "Vendor Management",
        "SaaS",

        # PROFESSIONAL
        "Requirements",
        "Requirements Gathering",
        "Stakeholder Management",
        "Risk Management",
        "Team Management",
        "Leadership",
        "Software Development",
        "IT Management",
        "IT Operations",
        "System Administration",
        "Cybersecurity"
    ]

    found_skills = []

    for skill in skills_database:

        if skill == "C":

            pattern = r"\bC\b"

        elif skill == "C++":

            pattern = r"(?<!\w)C\+\+(?!\w)"

        elif skill == "C#":

            pattern = r"(?<!\w)C#(?!\w)"

        elif skill == "Node.js":

            pattern = r"\bNode\.js\b"

        elif skill == "API":

            pattern = r"\bAPI\b"

        elif skill == "APIs":

            pattern = r"\bAPIs\b"

        else:

            pattern = (
                r"\b"
                +
                re.escape(skill)
                +
                r"\b"
            )

        if re.search(
            pattern,
            text,
            re.IGNORECASE
        ):

            found_skills.append(
                skill
            )

    # Remove API duplicate
    if (
        "API" in found_skills
        and
        "APIs" in found_skills
    ):

        found_skills.remove(
            "API"
        )

    return found_skills


# =========================================================
# DATE PARSER
# =========================================================

def parse_resume_date(date_text):

    formats = [
        "%B %Y",
        "%b %Y"
    ]

    for fmt in formats:

        try:

            return datetime.strptime(
                date_text.strip(),
                fmt
            )

        except ValueError:

            continue

    return None


# =========================================================
# EXPERIENCE DETECTION
# =========================================================

def detect_experience(text):

    work_match = re.search(
        r"WORK EXPERIENCE(.*)",
        text,
        re.IGNORECASE | re.DOTALL
    )

    if not work_match:

        return "Not detected"

    work_text = work_match.group(1)

    pattern = (
        r"([A-Za-z]+\s+\d{4})"
        r"\s*[-â€“/]\s*"
        r"(current|present|[A-Za-z]+\s+\d{4})"
    )

    matches = re.findall(
        pattern,
        work_text,
        re.IGNORECASE
    )

    total_months = 0

    for start_date, end_date in matches:

        start = parse_resume_date(
            start_date
        )

        if end_date.lower() in [
            "current",
            "present"
        ]:

            end = datetime.now()

        else:

            end = parse_resume_date(
                end_date
            )

        if start and end:

            months = (
                (end.year - start.year) * 12
                +
                (end.month - start.month)
            )

            if months > 0:

                total_months += months

    if total_months == 0:

        return "Not detected"

    years = total_months / 12

    return f"{years:.1f}+ Years"


# =========================================================
# EXPERIENCE TO NUMBER
# =========================================================

def experience_to_years(experience):

    match = re.search(
        r"(\d+(?:\.\d+)?)",
        experience
    )

    if match:

        return float(
            match.group(1)
        )

    return 0


# =========================================================
# JOB DATABASE
# =========================================================

def get_job_roles():

    return {

        "IT Manager": {

            "core_skills": [
                "python",
                "project management",
                "server",
                "network infrastructure",
                "saas",
                "apis"
            ],

            "supporting_skills": [
                "sdlc",
                "agile",
                "jira",
                "lean"
            ],

            "keywords": [
                "it manager",
                "information technology manager",
                "it management"
            ],

            "minimum_experience": 4
        },

        "Technology Manager": {

            "core_skills": [
                "sdlc",
                "server",
                "network infrastructure",
                "project management",
                "leadership",
                "it management"
            ],

            "supporting_skills": [
                "python",
                "apis",
                "agile",
                "jira"
            ],

            "keywords": [
                "technology manager",
                "technology management",
                "technology leadership"
            ],

            "minimum_experience": 4
        },

        "Technical Project Manager": {

            "core_skills": [
                "project management",
                "agile",
                "jira",
                "risk management",
                "stakeholder management",
                "team management"
            ],

            "supporting_skills": [
                "saas",
                "apis",
                "server",
                "sdlc"
            ],

            "keywords": [
                "technical project manager",
                "technical project",
                "technology project"
            ],

            "minimum_experience": 3
        },

        "IT Project Manager": {

            "core_skills": [
                "project management",
                "agile",
                "jira",
                "sdlc",
                "user stories",
                "tasks"
            ],

            "supporting_skills": [
                "risk management",
                "stakeholder management",
                "saas"
            ],

            "keywords": [
                "it project manager",
                "project manager",
                "project management",
                "delivery manager"
            ],

            "minimum_experience": 3
        },

        "IT Business Analyst": {

            "core_skills": [
                "business analysis",
                "requirements",
                "requirements gathering",
                "user stories",
                "sdlc",
                "jira"
            ],

            "supporting_skills": [
                "data analysis",
                "sql",
                "project management"
            ],

            "keywords": [
                "it business analyst",
                "business analyst",
                "business analysis",
                "requirements analyst"
            ],

            "minimum_experience": 2
        },

        "Product / Business Analyst": {

            "core_skills": [
                "business analysis",
                "product management",
                "user stories",
                "product backlog",
                "epics",
                "features"
            ],

            "supporting_skills": [
                "requirements",
                "data analysis",
                "jira"
            ],

            "keywords": [
                "product analyst",
                "product manager",
                "product owner",
                "business analyst"
            ],

            "minimum_experience": 2
        },

        "IT Operations Manager": {

            "core_skills": [
                "server",
                "network infrastructure",
                "it operations",
                "system administration",
                "leadership",
                "project management"
            ],

            "supporting_skills": [
                "cybersecurity",
                "jira",
                "agile"
            ],

            "keywords": [
                "it operations manager",
                "operations manager",
                "infrastructure manager",
                "system administrator"
            ],

            "minimum_experience": 4
        },

        "Cloud / Technology Manager": {

            "core_skills": [
                "aws",
                "azure",
                "cloud computing",
                "project management",
                "apis",
                "server"
            ],

            "supporting_skills": [
                "python",
                "network infrastructure",
                "sdlc"
            ],

            "keywords": [
                "cloud manager",
                "cloud technology",
                "cloud infrastructure",
                "cloud engineer"
            ],

            "minimum_experience": 3
        },

        "Software Developer": {

            "core_skills": [
                "python",
                "java",
                "javascript",
                "software development",
                "git"
            ],

            "supporting_skills": [
                "sql",
                "apis"
            ],

            "keywords": [
                "software developer",
                "software engineer",
                "application developer"
            ],

            "minimum_experience": 1
        },

        "Python Developer": {

            "core_skills": [
                "python",
                "git",
                "apis",
                "sql"
            ],

            "supporting_skills": [
                "django",
                "flask"
            ],

            "keywords": [
                "python developer",
                "python engineer",
                "python development"
            ],

            "minimum_experience": 1
        },

        "Full Stack Developer": {

            "core_skills": [
                "javascript",
                "html",
                "css",
                "react",
                "node.js"
            ],

            "supporting_skills": [
                "sql",
                "git"
            ],

            "keywords": [
                "full stack",
                "full-stack developer",
                "web developer"
            ],

            "minimum_experience": 1
        },

        "Frontend Developer": {

            "core_skills": [
                "javascript",
                "html",
                "css",
                "react",
                "typescript"
            ],

            "supporting_skills": [
                "git",
                "vue",
                "angular"
            ],

            "keywords": [
                "frontend developer",
                "front-end developer",
                "frontend engineer",
                "ui developer"
            ],

            "minimum_experience": 1
        },

        "Backend Developer": {

            "core_skills": [
                "python",
                "java",
                "node.js",
                "sql",
                "apis"
            ],

            "supporting_skills": [
                "git",
                "server"
            ],

            "keywords": [
                "backend developer",
                "back-end developer",
                "backend engineer",
                "server-side"
            ],

            "minimum_experience": 1
        },

        "Data Analyst": {

            "core_skills": [
                "sql",
                "excel",
                "data analysis",
                "power bi",
                "tableau"
            ],

            "supporting_skills": [
                "python",
                "mysql"
            ],

            "keywords": [
                "data analyst",
                "data analysis",
                "reporting analyst",
                "business intelligence"
            ],

            "minimum_experience": 1
        },

        "Data Scientist": {

            "core_skills": [
                "python",
                "data science",
                "machine learning",
                "sql",
                "data analysis"
            ],

            "supporting_skills": [
                "deep learning",
                "tensorflow",
                "pytorch"
            ],

            "keywords": [
                "data scientist",
                "data science",
                "statistical analysis"
            ],

            "minimum_experience": 2
        },

        "AI / ML Engineer": {

            "core_skills": [
                "python",
                "machine learning",
                "deep learning",
                "artificial intelligence"
            ],

            "supporting_skills": [
                "tensorflow",
                "pytorch",
                "nlp"
            ],

            "keywords": [
                "machine learning engineer",
                "ml engineer",
                "ai engineer",
                "artificial intelligence engineer"
            ],

            "minimum_experience": 1
        }
    }


# =========================================================
# ROLE TITLE DETECTION
# =========================================================

def role_title_match(
    role,
    resume_text
):

    resume_lower = resume_text.lower()

    title_patterns = {

        "IT Manager": [
            "it manager",
            "information technology manager"
        ],

        "Technology Manager": [
            "technology manager"
        ],

        "Technical Project Manager": [
            "technical project manager"
        ],

        "IT Project Manager": [
            "it project manager"
        ],

        "IT Business Analyst": [
            "it business analyst"
        ],

        "Product / Business Analyst": [
            "product analyst",
            "product manager",
            "product owner"
        ],

        "IT Operations Manager": [
            "it operations manager"
        ],

        "Cloud / Technology Manager": [
            "cloud manager",
            "cloud technology manager"
        ],

        "Software Developer": [
            "software developer",
            "software engineer"
        ],

        "Python Developer": [
            "python developer"
        ],

        "Full Stack Developer": [
            "full stack developer",
            "full-stack developer"
        ],

        "Frontend Developer": [
            "frontend developer",
            "front-end developer"
        ],

        "Backend Developer": [
            "backend developer",
            "back-end developer"
        ],

        "Data Analyst": [
            "data analyst"
        ],

        "Data Scientist": [
            "data scientist"
        ],

        "AI / ML Engineer": [
            "ai engineer",
            "machine learning engineer",
            "ml engineer"
        ]
    }

    for title in title_patterns.get(
        role,
        []
    ):

        if title in resume_lower:

            return True

    return False


# =========================================================
# SMART JOB MATCHING
# =========================================================

def calculate_job_matches(
    skills_lower,
    resume_text,
    experience
):

    job_roles = get_job_roles()

    experience_years = experience_to_years(
        experience
    )

    results = []

    for role, details in job_roles.items():

        core_skills = details[
            "core_skills"
        ]

        supporting_skills = details[
            "supporting_skills"
        ]

        keywords = details[
            "keywords"
        ]

        minimum_experience = details[
            "minimum_experience"
        ]

        matched_core = []

        missing_core = []

        for skill in core_skills:

            if skill.lower() in skills_lower:

                matched_core.append(
                    skill
                )

            else:

                missing_core.append(
                    skill
                )

        if core_skills:

            core_score = (
                len(matched_core)
                /
                len(core_skills)
            ) * 100

        else:

            core_score = 0

        matched_supporting = []

        for skill in supporting_skills:

            if skill.lower() in skills_lower:

                matched_supporting.append(
                    skill
                )

        if supporting_skills:

            supporting_score = (
                len(matched_supporting)
                /
                len(supporting_skills)
            ) * 100

        else:

            supporting_score = 0

        if experience_years <= 0:

            experience_score = 40

        elif experience_years >= minimum_experience:

            experience_score = 100

        else:

            experience_score = (
                experience_years
                /
                minimum_experience
            ) * 100

        keyword_matches = 0

        for keyword in keywords:

            if keyword.lower() in resume_text.lower():

                keyword_matches += 1

        if keywords:

            keyword_score = (
                keyword_matches
                /
                len(keywords)
            ) * 100

        else:

            keyword_score = 0

        exact_title = role_title_match(
            role,
            resume_text
        )

        if exact_title:

            title_score = 100

        else:

            title_score = 0

        final_score = (

            core_score * 0.55

            +

            supporting_score * 0.10

            +

            experience_score * 0.20

            +

            keyword_score * 0.05

            +

            title_score * 0.10
        )

        missing_core_count = len(
            missing_core
        )

        if missing_core_count >= 5:

            final_score -= 10

        elif missing_core_count == 4:

            final_score -= 8

        elif missing_core_count == 3:

            final_score -= 6

        elif missing_core_count == 2:

            final_score -= 4

        elif missing_core_count == 1:

            final_score -= 2

        if not exact_title:

            if role in [
                "Technology Manager",
                "Technical Project Manager",
                "IT Project Manager",
                "IT Business Analyst",
                "Product / Business Analyst",
                "IT Operations Manager",
                "Cloud / Technology Manager"
            ]:

                final_score -= 5

        final_score = round(
            max(
                0,
                min(
                    final_score,
                    95
                )
            )
        )

        if final_score >= 85:

            match_level = "Excellent Match"

        elif final_score >= 75:

            match_level = "Strong Match"

        elif final_score >= 60:

            match_level = "Good Match"

        else:

            match_level = "Potential Match"

        matched_skills = (
            matched_core
            +
            matched_supporting
        )

        reason_parts = []

        if matched_core:

            reason_parts.append(
                "core skills: "
                +
                ", ".join(
                    matched_core[:4]
                )
            )

        if matched_supporting:

            reason_parts.append(
                "supporting skills: "
                +
                ", ".join(
                    matched_supporting[:3]
                )
            )

        if exact_title:

            reason_parts.append(
                "resume title directly matches this role"
            )

        if experience_years >= minimum_experience:

            reason_parts.append(
                "experience meets the role level"
            )

        elif experience_years > 0:

            reason_parts.append(
                "experience is partially aligned"
            )

        if missing_core:

            reason_parts.append(
                "missing core skills: "
                +
                ", ".join(
                    missing_core[:3]
                )
            )

        if not reason_parts:

            reason_parts.append(
                "limited resume alignment"
            )

        reason = (
            match_level
            +
            " based on "
            +
            " and ".join(
                reason_parts
            )
        )

        if len(matched_skills) >= 1:

            results.append({

                "role":
                    role,

                "match_percentage":
                    final_score,

                "match_level":
                    match_level,

                "matched_skills":
                    matched_skills,

                "missing_skills":
                    missing_core,

                "reason":
                    reason
            })

    results.sort(
        key=lambda item:
        item["match_percentage"],
        reverse=True
    )

    results = results[:5]

    job_matches = [

        item["role"]

        for item in results
    ]

    return (
        job_matches,
        results
    )


# =========================================================
# JOB-SPECIFIC SKILL GAP ENGINE
# =========================================================

def calculate_skill_gap(
    skills_lower,
    primary_role=None
):

    role_skill_gaps = {

        "IT Manager": [

            {
                "skill": "Cloud Computing",
                "priority": "High",
                "related": [
                    "cloud computing",
                    "aws",
                    "azure",
                    "google cloud"
                ]
            },

            {
                "skill": "Cybersecurity",
                "priority": "High",
                "related": [
                    "cybersecurity",
                    "network infrastructure",
                    "server",
                    "system administration"
                ]
            },

            {
                "skill": "IT Operations",
                "priority": "High",
                "related": [
                    "it operations",
                    "system administration",
                    "server",
                    "network infrastructure"
                ]
            },

            {
                "skill": "AWS",
                "priority": "Medium",
                "related": [
                    "aws",
                    "cloud computing",
                    "azure"
                ]
            },

            {
                "skill": "Data Analysis",
                "priority": "Medium",
                "related": [
                    "data analysis",
                    "sql",
                    "excel",
                    "power bi",
                    "tableau"
                ]
            },

            {
                "skill": "Power BI",
                "priority": "Medium",
                "related": [
                    "power bi",
                    "data analysis",
                    "excel",
                    "tableau"
                ]
            },

            {
                "skill": "Artificial Intelligence",
                "priority": "Low",
                "related": [
                    "artificial intelligence",
                    "machine learning",
                    "deep learning",
                    "nlp"
                ]
            },

            {
                "skill": "Machine Learning",
                "priority": "Low",
                "related": [
                    "machine learning",
                    "artificial intelligence",
                    "data science",
                    "python"
                ]
            }
        ],

        "Technology Manager": [

            {
                "skill": "Cloud Computing",
                "priority": "High",
                "related": [
                    "cloud computing",
                    "aws",
                    "azure",
                    "google cloud"
                ]
            },

            {
                "skill": "Cybersecurity",
                "priority": "High",
                "related": [
                    "cybersecurity",
                    "network infrastructure",
                    "server",
                    "system administration"
                ]
            },

            {
                "skill": "Leadership",
                "priority": "High",
                "related": [
                    "leadership",
                    "team management",
                    "stakeholder management"
                ]
            },

            {
                "skill": "AWS",
                "priority": "Medium",
                "related": [
                    "aws",
                    "cloud computing",
                    "azure"
                ]
            },

            {
                "skill": "Data Analysis",
                "priority": "Medium",
                "related": [
                    "data analysis",
                    "sql",
                    "excel",
                    "power bi"
                ]
            },

            {
                "skill": "Power BI",
                "priority": "Low",
                "related": [
                    "power bi",
                    "data analysis",
                    "excel"
                ]
            }
        ],

        "Technical Project Manager": [

            {
                "skill": "Risk Management",
                "priority": "High",
                "related": [
                    "risk management",
                    "project management",
                    "agile"
                ]
            },

            {
                "skill": "Stakeholder Management",
                "priority": "High",
                "related": [
                    "stakeholder management",
                    "requirements",
                    "requirements gathering"
                ]
            },

            {
                "skill": "Team Management",
                "priority": "High",
                "related": [
                    "team management",
                    "leadership",
                    "project management"
                ]
            },

            {
                "skill": "Cloud Computing",
                "priority": "Medium",
                "related": [
                    "cloud computing",
                    "aws",
                    "azure"
                ]
            },

            {
                "skill": "Cybersecurity",
                "priority": "Low",
                "related": [
                    "cybersecurity",
                    "network infrastructure",
                    "server"
                ]
            }
        ],

        "IT Project Manager": [

            {
                "skill": "Risk Management",
                "priority": "High",
                "related": [
                    "risk management",
                    "project management",
                    "agile"
                ]
            },

            {
                "skill": "Stakeholder Management",
                "priority": "High",
                "related": [
                    "stakeholder management",
                    "requirements",
                    "requirements gathering"
                ]
            },

            {
                "skill": "Team Management",
                "priority": "High",
                "related": [
                    "team management",
                    "leadership",
                    "project management"
                ]
            },

            {
                "skill": "Cloud Computing",
                "priority": "Medium",
                "related": [
                    "cloud computing",
                    "aws",
                    "azure"
                ]
            },

            {
                "skill": "Data Analysis",
                "priority": "Low",
                "related": [
                    "data analysis",
                    "sql",
                    "excel"
                ]
            }
        ],

        "IT Business Analyst": [

            {
                "skill": "Requirements Gathering",
                "priority": "High",
                "related": [
                    "requirements gathering",
                    "requirements",
                    "business analysis"
                ]
            },

            {
                "skill": "SQL",
                "priority": "High",
                "related": [
                    "sql",
                    "mysql",
                    "postgresql",
                    "data analysis"
                ]
            },

            {
                "skill": "Data Analysis",
                "priority": "Medium",
                "related": [
                    "data analysis",
                    "sql",
                    "excel",
                    "power bi"
                ]
            },

            {
                "skill": "Power BI",
                "priority": "Medium",
                "related": [
                    "power bi",
                    "data analysis",
                    "excel"
                ]
            },

            {
                "skill": "Cloud Computing",
                "priority": "Low",
                "related": [
                    "cloud computing",
                    "aws",
                    "azure"
                ]
            }
        ],

        "Software Developer": [

            {
                "skill": "SQL",
                "priority": "High",
                "related": [
                    "sql",
                    "mysql",
                    "postgresql",
                    "mongodb"
                ]
            },

            {
                "skill": "Docker",
                "priority": "High",
                "related": [
                    "docker",
                    "kubernetes"
                ]
            },

            {
                "skill": "Git",
                "priority": "Medium",
                "related": [
                    "git",
                    "github"
                ]
            },

            {
                "skill": "Cloud Computing",
                "priority": "Medium",
                "related": [
                    "cloud computing",
                    "aws",
                    "azure"
                ]
            }
        ],

        "Python Developer": [

            {
                "skill": "SQL",
                "priority": "High",
                "related": [
                    "sql",
                    "mysql",
                    "postgresql"
                ]
            },

            {
                "skill": "Docker",
                "priority": "High",
                "related": [
                    "docker",
                    "kubernetes"
                ]
            },

            {
                "skill": "AWS",
                "priority": "Medium",
                "related": [
                    "aws",
                    "cloud computing"
                ]
            },

            {
                "skill": "Django",
                "priority": "Medium",
                "related": [
                    "django",
                    "python"
                ]
            }
        ],

        "Full Stack Developer": [

            {
                "skill": "React",
                "priority": "High",
                "related": [
                    "react",
                    "javascript",
                    "typescript"
                ]
            },

            {
                "skill": "Node.js",
                "priority": "High",
                "related": [
                    "node.js",
                    "javascript",
                    "express"
                ]
            },

            {
                "skill": "SQL",
                "priority": "Medium",
                "related": [
                    "sql",
                    "mysql",
                    "postgresql"
                ]
            },

            {
                "skill": "Docker",
                "priority": "Low",
                "related": [
                    "docker",
                    "kubernetes"
                ]
            }
        ],

        "Frontend Developer": [

            {
                "skill": "React",
                "priority": "High",
                "related": [
                    "react",
                    "javascript",
                    "typescript"
                ]
            },

            {
                "skill": "TypeScript",
                "priority": "High",
                "related": [
                    "typescript",
                    "javascript"
                ]
            },

            {
                "skill": "Git",
                "priority": "Medium",
                "related": [
                    "git",
                    "github"
                ]
            },

            {
                "skill": "Node.js",
                "priority": "Low",
                "related": [
                    "node.js",
                    "javascript"
                ]
            }
        ],

        "Backend Developer": [

            {
                "skill": "SQL",
                "priority": "High",
                "related": [
                    "sql",
                    "mysql",
                    "postgresql",
                    "mongodb"
                ]
            },

            {
                "skill": "Docker",
                "priority": "High",
                "related": [
                    "docker",
                    "kubernetes"
                ]
            },

            {
                "skill": "Cloud Computing",
                "priority": "Medium",
                "related": [
                    "cloud computing",
                    "aws",
                    "azure"
                ]
            },

            {
                "skill": "Kubernetes",
                "priority": "Low",
                "related": [
                    "kubernetes",
                    "docker"
                ]
            }
        ],

        "Data Analyst": [

            {
                "skill": "SQL",
                "priority": "High",
                "related": [
                    "sql",
                    "mysql",
                    "postgresql"
                ]
            },

            {
                "skill": "Power BI",
                "priority": "High",
                "related": [
                    "power bi",
                    "data analysis",
                    "excel"
                ]
            },

            {
                "skill": "Excel",
                "priority": "Medium",
                "related": [
                    "excel",
                    "data analysis"
                ]
            },

            {
                "skill": "Tableau",
                "priority": "Medium",
                "related": [
                    "tableau",
                    "power bi",
                    "data analysis"
                ]
            },

            {
                "skill": "Python",
                "priority": "Low",
                "related": [
                    "python",
                    "data science"
                ]
            }
        ],

        "Data Scientist": [

            {
                "skill": "Machine Learning",
                "priority": "High",
                "related": [
                    "machine learning",
                    "artificial intelligence",
                    "data science"
                ]
            },

            {
                "skill": "Python",
                "priority": "High",
                "related": [
                    "python"
                ]
            },

            {
                "skill": "SQL",
                "priority": "Medium",
                "related": [
                    "sql",
                    "mysql",
                    "postgresql"
                ]
            },

            {
                "skill": "Deep Learning",
                "priority": "Medium",
                "related": [
                    "deep learning",
                    "machine learning",
                    "tensorflow",
                    "pytorch"
                ]
            }
        ],

        "AI / ML Engineer": [

            {
                "skill": "Machine Learning",
                "priority": "High",
                "related": [
                    "machine learning",
                    "artificial intelligence",
                    "data science"
                ]
            },

            {
                "skill": "Deep Learning",
                "priority": "High",
                "related": [
                    "deep learning",
                    "machine learning",
                    "tensorflow",
                    "pytorch"
                ]
            },

            {
                "skill": "Python",
                "priority": "High",
                "related": [
                    "python"
                ]
            },

            {
                "skill": "TensorFlow",
                "priority": "Medium",
                "related": [
                    "tensorflow",
                    "deep learning"
                ]
            },

            {
                "skill": "PyTorch",
                "priority": "Medium",
                "related": [
                    "pytorch",
                    "deep learning"
                ]
            }
        ]
    }

    if primary_role not in role_skill_gaps:

        primary_role = "IT Manager"

    requirements = role_skill_gaps[
        primary_role
    ]

    skill_gap = []

    for item in requirements:

        target_skill = item[
            "skill"
        ].lower()

        if target_skill in skills_lower:

            progress = 100

        else:

            related_found = 0

            for related in item[
                "related"
            ]:

                if related in skills_lower:

                    related_found += 1

            if related_found > 0:

                progress = round(
                    (
                        related_found
                        /
                        len(
                            item["related"]
                        )
                    )
                    * 100
                )

            else:

                progress = 0

        if progress < 100:

            skill_gap.append({

                "skill":
                    item["skill"],

                "priority":
                    item["priority"],

                "progress":
                    progress
            })

    return skill_gap


# =========================================================
# LEARNING ROADMAP
# =========================================================

def generate_learning_roadmap(
    skill_gap_details
):

    roadmap = []

    for item in skill_gap_details:

        if item["priority"] == "High":

            roadmap.append(
                "Learn "
                +
                item["skill"]
                +
                " fundamentals"
            )

    for item in skill_gap_details:

        if item["priority"] == "Medium":

            roadmap.append(
                "Develop "
                +
                item["skill"]
                +
                " skills"
            )

    for item in skill_gap_details:

        if item["priority"] == "Low":

            roadmap.append(
                "Explore "
                +
                item["skill"]
                +
                " for future growth"
            )

    roadmap.append(
        "Build a real-world project using your new skills"
    )

    roadmap = roadmap[:7]

    return [

        f"{index}. {item}"

        for index, item in enumerate(
            roadmap,
            start=1
        )
    ]


# =========================================================
# PRIMARY CAREER ROLE
# =========================================================

def detect_primary_role(
    text,
    skills,
    job_matches
):

    resume_lower = text.lower()

    first_part = resume_lower[
        :2500
    ]

    direct_titles = [

        (
            "IT Manager",
            [
                "it manager",
                "information technology manager"
            ]
        ),

        (
            "Technology Manager",
            [
                "technology manager"
            ]
        ),

        (
            "Technical Project Manager",
            [
                "technical project manager"
            ]
        ),

        (
            "IT Project Manager",
            [
                "it project manager",
                "project manager"
            ]
        ),

        (
            "IT Business Analyst",
            [
                "it business analyst",
                "business analyst"
            ]
        ),

        (
            "IT Operations Manager",
            [
                "it operations manager",
                "operations manager"
            ]
        ),

        (
            "Data Scientist",
            [
                "data scientist"
            ]
        ),

        (
            "Data Analyst",
            [
                "data analyst"
            ]
        ),

        (
            "AI / ML Engineer",
            [
                "ai engineer",
                "machine learning engineer",
                "ml engineer"
            ]
        ),

        (
            "Full Stack Developer",
            [
                "full stack developer",
                "full-stack developer"
            ]
        ),

        (
            "Frontend Developer",
            [
                "frontend developer",
                "front-end developer"
            ]
        ),

        (
            "Backend Developer",
            [
                "backend developer",
                "back-end developer"
            ]
        ),

        (
            "Python Developer",
            [
                "python developer"
            ]
        ),

        (
            "Software Developer",
            [
                "software developer",
                "software engineer"
            ]
        )
    ]

    for role, titles in direct_titles:

        for title in titles:

            if title in first_part:

                return role

    skills_lower = [
        skill.lower()
        for skill in skills
    ]

    if (
        "machine learning" in skills_lower
        and
        "python" in skills_lower
    ):

        return "AI / ML Engineer"

    if (
        "data science" in skills_lower
        and
        "python" in skills_lower
    ):

        return "Data Scientist"

    if (
        "data analysis" in skills_lower
        and
        (
            "excel" in skills_lower
            or
            "power bi" in skills_lower
            or
            "tableau" in skills_lower
        )
    ):

        return "Data Analytics"

    if (
        "project management" in skills_lower
        and
        (
            "agile" in skills_lower
            or
            "sdlc" in skills_lower
        )
    ):

        return "IT Management / Technology"

    if job_matches:

        top_role = job_matches[0]

        if top_role in [
            "IT Manager",
            "Technology Manager",
            "IT Operations Manager",
            "IT Project Manager",
            "Technical Project Manager"
        ]:

            return "IT Management / Technology"

        if top_role in [
            "Data Analyst",
            "Data Scientist"
        ]:

            return "Data Analytics"

        if top_role in [
            "Software Developer",
            "Python Developer",
            "Full Stack Developer",
            "Frontend Developer",
            "Backend Developer"
        ]:

            return "Software Development"

        if top_role == "AI / ML Engineer":

            return "AI / Data Technology"

    return "Technology / IT"


# =========================================================
# CAREER PROFILE
# =========================================================

def generate_career_profile(
    text,
    skills,
    job_matches,
    experience
):

    primary_role = detect_primary_role(
        text,
        skills,
        job_matches
    )

    return {

        "experience":
            experience,

        "primary_role":
            primary_role,

        "strengths":
            skills[:10],

        "recommended_roles":
            job_matches[:5]
    }


# =========================================================
# REAL GEMINI AI RESUME ANALYSIS
# =========================================================

def generate_ai_analysis(
    resume_text,
    existing_skills,
    existing_jobs,
    experience
):

    fallback = {

        "enabled":
            False,

        "status":
            "AI analysis unavailable",

        "summary":
            "AI analysis is not available right now.",

        "primary_role":
            None,

        "strengths":
            existing_skills[:6],

        "improvement_areas":
            [],

        "career_advice":
            "Continue developing skills related to your recommended roles.",

        "roadmap":
            []
    }

    if gemini_client is None:

        fallback["status"] = (
            "Gemini API key not configured"
        )

        return fallback

    try:

        resume_for_ai = (
            resume_text
            .encode(
                "utf-8",
                errors="ignore"
            )
            .decode(
                "utf-8",
                errors="ignore"
            )
        )

    except Exception:

        resume_for_ai = str(
            resume_text
        )

    resume_for_ai = re.sub(
        r"[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]",
        " ",
        resume_for_ai
    )

    resume_for_ai = resume_for_ai[
        :18000
    ]

    safe_skills = [
        str(skill)
        for skill in existing_skills
    ]

    safe_jobs = [
        str(job)
        for job in existing_jobs
    ]

    safe_experience = str(
        experience
    )

    prompt = f"""
You are an AI career intelligence assistant for a project called Talent Vector.

Analyze the following resume carefully.

Return ONLY valid JSON.
Do not use markdown.
Do not add ``` or explanations outside JSON.

The JSON must contain exactly these keys:

{{
  "summary": "2-4 sentence professional summary",
  "primary_role": "best career role based on the resume",
  "strengths": [
    "strength 1",
    "strength 2",
    "strength 3",
    "strength 4"
  ],
  "improvement_areas": [
    "area 1",
    "area 2",
    "area 3"
  ],
  "career_advice": "specific useful career advice",
  "roadmap": [
    "step 1",
    "step 2",
    "step 3",
    "step 4",
    "step 5"
  ]
}}

Rules:

- Base the answer only on the resume.
- Do not invent qualifications.
- Keep recommendations realistic.
- Prefer skills and roles supported by the resume.
- The roadmap should be practical and career-focused.
- Do not calculate job-match percentages.
- Do not change or override the application's existing job matching.
- Do not change the application's existing skill-gap calculation.

Existing detected skills:
{safe_skills}

Existing recommended jobs:
{safe_jobs}

Detected experience:
{safe_experience}

RESUME:
{resume_for_ai}
"""

    try:

        response = gemini_client.models.generate_content(

            model="gemini-3.6-flash",

            contents=prompt
        )

        output_text = response.text

        if not output_text:

            raise ValueError(
                "Gemini returned empty output."
            )

        output_text = output_text.strip()

        output_text = re.sub(
            r"^```json\s*",
            "",
            output_text,
            flags=re.IGNORECASE
        )

        output_text = re.sub(
            r"^```\s*",
            "",
            output_text
        )

        output_text = re.sub(
            r"\s*```$",
            "",
            output_text
        )

        ai_data = json.loads(
            output_text
        )

        summary = ai_data.get(
            "summary",
            fallback["summary"]
        )

        primary_role = ai_data.get(
            "primary_role"
        )

        strengths = ai_data.get(
            "strengths",
            []
        )

        improvement_areas = ai_data.get(
            "improvement_areas",
            []
        )

        career_advice = ai_data.get(
            "career_advice",
            ""
        )

        roadmap = ai_data.get(
            "roadmap",
            []
        )

        if not isinstance(
            strengths,
            list
        ):

            strengths = []

        if not isinstance(
            improvement_areas,
            list
        ):

            improvement_areas = []

        if not isinstance(
            roadmap,
            list
        ):

            roadmap = []

        return {

            "enabled":
                True,

            "status":
                "Gemini AI analysis completed successfully",

            "summary":
                str(summary),

            "primary_role":
                str(primary_role)
                if primary_role
                else None,

            "strengths":
                [
                    str(item)
                    for item in strengths[:6]
                ],

            "improvement_areas":
                [
                    str(item)
                    for item in improvement_areas[:5]
                ],

            "career_advice":
                str(career_advice),

            "roadmap":
                [
                    str(item)
                    for item in roadmap[:7]
                ]
        }

    except Exception as error:

        print(
            "Gemini AI analysis error:",
            repr(error)
        )

        fallback["status"] = (
            "Gemini AI analysis failed; using standard analysis"
        )

        fallback["error"] = str(
            error
        )

        return fallback


# =========================================================
# COMPLETE RESUME ANALYSIS
# =========================================================

def analyze_resume(text):

    skills = detect_skills(
        text
    )

    experience = detect_experience(
        text
    )

    skills_lower = [
        skill.lower()
        for skill in skills
    ]

    (
        job_matches,
        job_match_details
    ) = calculate_job_matches(
        skills_lower,
        text,
        experience
    )

    detected_role = detect_primary_role(
        text,
        skills,
        job_matches
    )

    skill_gap_details = calculate_skill_gap(
        skills_lower,
        detected_role
    )

    skill_gap = [
        item["skill"]
        for item in skill_gap_details
    ]

    learning_roadmap = generate_learning_roadmap(
        skill_gap_details
    )

    career_profile = generate_career_profile(
        text,
        skills,
        job_matches,
        experience
    )

    ai_analysis = generate_ai_analysis(

        resume_text=text,

        existing_skills=skills,

        existing_jobs=job_matches,

        experience=experience
    )

    if ai_analysis.get(
        "enabled",
        False
    ):

        ai_primary_role = ai_analysis.get(
            "primary_role"
        )

        if ai_primary_role:

            career_profile[
                "ai_primary_role"
            ] = ai_primary_role

        career_profile[
            "ai_summary"
        ] = ai_analysis.get(
            "summary",
            ""
        )

        career_profile[
            "ai_strengths"
        ] = ai_analysis.get(
            "strengths",
            []
        )

        career_profile[
            "ai_improvement_areas"
        ] = ai_analysis.get(
            "improvement_areas",
            []
        )

        career_profile[
            "ai_career_advice"
        ] = ai_analysis.get(
            "career_advice",
            ""
        )

        ai_roadmap = ai_analysis.get(
            "roadmap",
            []
        )

        if ai_roadmap:

            learning_roadmap = [

                f"{index}. {item}"

                for index, item in enumerate(
                    ai_roadmap,
                    start=1
                )
            ]

    return {

        "skills":
            skills,

        "experience":
            experience,

        "job_matches":
            job_matches,

        "job_match_details":
            job_match_details,

        "skill_gap":
            skill_gap[:8],

        "skill_gap_details":
            skill_gap_details[:8],

        "learning_roadmap":
            learning_roadmap,

        "career_profile":
            career_profile,

        "ai_analysis":
            ai_analysis,

        "ai_powered":
            ai_analysis.get(
                "enabled",
                False
            ),

        "resume_length":
            len(text),

        "status":
            "Resume analyzed successfully"
    }


# =========================================================
# ADMIN ACCESS PROTECTION
# =========================================================

# =========================================================
# LOGIN ACCESS PROTECTION
# =========================================================

def login_required(view_function):
    @wraps(view_function)
    def wrapped_view(*args, **kwargs):

        user_id = session.get("user_id")

        if not user_id:
            return jsonify({
                "success": False,
                "message": "Please log in to use this feature."
            }), 401

        user = db.session.get(User, user_id)

        if not user or user.status != "active":
            session.clear()
            return jsonify({
                "success": False,
                "message": "Your account is unavailable. Please log in again."
            }), 401

        return view_function(*args, **kwargs)

    return wrapped_view

def admin_required(view_function):
    @wraps(view_function)
    def wrapped_view(*args, **kwargs):

        user_id = session.get("user_id")

        if not user_id:
            return jsonify({
                "success": False,
                "message": "Authentication required."
            }), 401

        user = db.session.get(User, user_id)

        if not user or user.status != "active":
            session.clear()
            return jsonify({
                "success": False,
                "message": "Account unavailable. Please log in again."
            }), 401

        if user.role != "admin":
            return jsonify({
                "success": False,
                "message": "Admin access required."
            }), 403

        return view_function(*args, **kwargs)

    return wrapped_view


# =========================================================
# ADMIN DASHBOARD API
# =========================================================

@app.route("/api/admin/dashboard", methods=["GET"])
@admin_required
def admin_dashboard():

    try:
        return jsonify({
            "success": True,
            "dashboard": {
                "total_users": User.query.count(),
                "active_users": User.query.filter_by(status="active").count(),
                "blocked_users": User.query.filter_by(status="blocked").count(),
                "total_resumes": Resume.query.count(),
                "total_analyses": ResumeAnalysis.query.count(),
                "total_job_matches": JobMatch.query.count(),
                "total_activities": ActivityLog.query.count()
            }
        }), 200

    except Exception:
        db.session.rollback()
        app.logger.exception("Admin dashboard request failed")

        return jsonify({
            "success": False,
            "message": "Could not load dashboard statistics."
        }), 500


# =========================================================
# ADMIN USER MANAGEMENT APIs
# =========================================================

@app.route("/api/admin/users", methods=["GET"])
@admin_required
def admin_get_users():

    try:
        search = request.args.get("search", "").strip()
        page = request.args.get("page", 1, type=int)
        per_page = request.args.get("per_page", 10, type=int)

        page = max(page or 1, 1)
        per_page = min(max(per_page or 10, 1), 100)

        query = User.query

        if search:
            term = f"%{search}%"
            query = query.filter(
                db.or_(
                    User.name.ilike(term),
                    User.email.ilike(term)
                )
            )

        pagination = query.order_by(
            User.created_at.desc()
        ).paginate(
            page=page,
            per_page=per_page,
            error_out=False
        )

        users = []

        for user in pagination.items:
            users.append({
                "id": user.id,
                "name": user.name,
                "email": user.email,
                "role": user.role,
                "status": user.status,
                "block_reason": user.block_reason,
                "created_at": user.created_at.isoformat() if user.created_at else None,
                "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None
            })

        return jsonify({
            "success": True,
            "users": users,
            "pagination": {
                "page": pagination.page,
                "per_page": pagination.per_page,
                "total": pagination.total,
                "pages": pagination.pages
            }
        }), 200

    except Exception:
        db.session.rollback()
        app.logger.exception("Admin user listing failed")

        return jsonify({
            "success": False,
            "message": "Could not load users."
        }), 500


# =========================================================
# BLOCK USER
# =========================================================

@app.route("/api/admin/users/<int:user_id>/block", methods=["POST"])
@admin_required
def admin_block_user(user_id):

    data = request.get_json(silent=True) or {}
    reason = str(data.get("reason", "")).strip()

    if not reason or len(reason) > 1000:
        return jsonify({
            "success": False,
            "message": "Please provide a valid block reason (maximum 1000 characters)."
        }), 400

    try:
        user = db.session.get(User, user_id)

        if not user:
            return jsonify({
                "success": False,
                "message": "User not found."
            }), 404

        if user.role == "admin":
            return jsonify({
                "success": False,
                "message": "Admin accounts cannot be blocked through this API."
            }), 403

        if user.status == "blocked":
            return jsonify({
                "success": False,
                "message": "This user is already blocked."
            }), 409

        user.status = "blocked"
        user.block_reason = reason
        user.blocked_at = datetime.now(timezone.utc)

        db.session.add(ActivityLog(
            user_id=user.id,
            event_type="user_blocked",
            description=f"User account blocked. Reason: {reason}",
            ip_address=(request.headers.get("X-Forwarded-For", request.remote_addr) or "")[:45],
            user_agent=(request.headers.get("User-Agent") or "")[:1000]
        ))

        db.session.commit()

        return jsonify({
            "success": True,
            "message": "User blocked successfully."
        }), 200

    except Exception:
        db.session.rollback()
        app.logger.exception("Admin block user failed")

        return jsonify({
            "success": False,
            "message": "Could not block user."
        }), 500


# =========================================================
# UNBLOCK USER
# =========================================================

@app.route("/api/admin/users/<int:user_id>/unblock", methods=["POST"])
@admin_required
def admin_unblock_user(user_id):

    try:
        user = db.session.get(User, user_id)

        if not user:
            return jsonify({
                "success": False,
                "message": "User not found."
            }), 404

        if user.role == "admin":
            return jsonify({
                "success": False,
                "message": "Admin accounts cannot be modified through this API."
            }), 403

        if user.status != "blocked":
            return jsonify({
                "success": False,
                "message": "This user is not blocked."
            }), 409

        user.status = "active"
        user.block_reason = None
        user.blocked_at = None

        db.session.add(ActivityLog(
            user_id=user.id,
            event_type="user_unblocked",
            description="User account unblocked.",
            ip_address=(request.headers.get("X-Forwarded-For", request.remote_addr) or "")[:45],
            user_agent=(request.headers.get("User-Agent") or "")[:1000]
        ))

        db.session.commit()

        return jsonify({
            "success": True,
            "message": "User unblocked successfully."
        }), 200

    except Exception:
        db.session.rollback()
        app.logger.exception("Admin unblock user failed")

        return jsonify({
            "success": False,
            "message": "Could not unblock user."
        }), 500



# =========================================================
# ADMIN RESUME ANALYTICS API
# =========================================================

@app.route("/api/admin/resume-analytics", methods=["GET"])
@admin_required
def admin_resume_analytics():

    try:
        total_resumes = Resume.query.count()
        total_analyses = ResumeAnalysis.query.count()

        completed_analyses = ResumeAnalysis.query.filter_by(
            status="completed"
        ).count()

        failed_analyses = ResumeAnalysis.query.filter_by(
            status="failed"
        ).count()

        recent_resumes = (
            db.session.query(Resume, User)
            .join(User, Resume.user_id == User.id)
            .order_by(Resume.uploaded_at.desc())
            .limit(10)
            .all()
        )

        recent_uploads = []

        for resume, user in recent_resumes:
            recent_uploads.append({
                "resume_id": resume.id,
                "filename": resume.original_filename,
                "file_type": resume.file_type,
                "file_size": resume.file_size,
                "uploaded_at": (
                    resume.uploaded_at.isoformat()
                    if resume.uploaded_at else None
                ),
                "user": {
                    "id": user.id,
                    "name": user.name,
                    "email": user.email
                }
            })

        return jsonify({
            "success": True,
            "analytics": {
                "total_resumes": total_resumes,
                "total_analyses": total_analyses,
                "completed_analyses": completed_analyses,
                "failed_analyses": failed_analyses,
                "recent_uploads": recent_uploads
            }
        }), 200

    except Exception:
        db.session.rollback()
        app.logger.exception("Resume analytics failed")

        return jsonify({
            "success": False,
            "message": "Could not load resume analytics."
        }), 500


# =========================================================
# ADMIN ACTIVITY LOGS API
# =========================================================

@app.route("/api/admin/activity-logs", methods=["GET"])
@admin_required
def admin_activity_logs():

    try:
        page = request.args.get("page", 1, type=int)
        per_page = request.args.get("per_page", 20, type=int)
        event_type = request.args.get("event_type", "").strip()
        search = request.args.get("search", "").strip()

        page = max(page or 1, 1)
        per_page = min(max(per_page or 20, 1), 100)

        query = (
            db.session.query(ActivityLog, User)
            .outerjoin(User, ActivityLog.user_id == User.id)
        )

        if event_type:
            query = query.filter(
                ActivityLog.event_type == event_type
            )

        if search:
            term = f"%{search}%"
            query = query.filter(
                db.or_(
                    ActivityLog.description.ilike(term),
                    ActivityLog.event_type.ilike(term),
                    User.name.ilike(term),
                    User.email.ilike(term)
                )
            )

        pagination = query.order_by(
            ActivityLog.created_at.desc()
        ).paginate(
            page=page,
            per_page=per_page,
            error_out=False
        )

        activities = []

        for log, user in pagination.items:
            activities.append({
                "id": log.id,
                "event_type": log.event_type,
                "description": log.description,
                "ip_address": log.ip_address,
                "created_at": (
                    log.created_at.isoformat()
                    if log.created_at else None
                ),
                "user": {
                    "id": user.id,
                    "name": user.name,
                    "email": user.email
                } if user else None
            })

        return jsonify({
            "success": True,
            "activities": activities,
            "pagination": {
                "page": pagination.page,
                "per_page": pagination.per_page,
                "total": pagination.total,
                "pages": pagination.pages
            }
        }), 200

    except Exception:
        db.session.rollback()
        app.logger.exception("Admin activity logs failed")

        return jsonify({
            "success": False,
            "message": "Could not load activity logs."
        }), 500


# =========================================================

# =========================================================
# ADMIN WEBSITE SETTINGS API
# =========================================================

@app.route("/api/admin/settings", methods=["GET"])
@admin_required
def admin_get_settings():
    try:
        settings = WebsiteSetting.query.order_by(
            WebsiteSetting.setting_key.asc()
        ).all()

        result = [{
            "id": setting.id,
            "key": setting.setting_key,
            "value": setting.setting_value,
            "updated_at": setting.updated_at.isoformat() if setting.updated_at else None
        } for setting in settings]

        return jsonify({"success": True, "settings": result}), 200

    except Exception:
        db.session.rollback()
        app.logger.exception("Admin settings retrieval failed")
        return jsonify({
            "success": False,
            "message": "Could not load website settings."
        }), 500


@app.route("/api/admin/settings", methods=["PUT"])
@admin_required
def admin_update_setting():
    data = request.get_json(silent=True) or {}

    key = data.get("key")

    if not isinstance(key, str) or not key.strip() or len(key.strip()) > 120:
        return jsonify({
            "success": False,
            "message": "A valid setting key is required."
        }), 400

    if "value" not in data:
        return jsonify({
            "success": False,
            "message": "Setting value is required."
        }), 400

    key = key.strip()
    value = data["value"]

    try:
        setting = WebsiteSetting.query.filter_by(setting_key=key).first()

        if setting:
            setting.setting_value = value
            setting.updated_at = datetime.now(timezone.utc)
            message = "Website setting updated successfully."
        else:
            setting = WebsiteSetting(
                setting_key=key,
                setting_value=value
            )
            db.session.add(setting)
            message = "Website setting created successfully."

        db.session.commit()

        return jsonify({
            "success": True,
            "message": message,
            "setting": {
                "id": setting.id,
                "key": setting.setting_key,
                "value": setting.setting_value,
                "updated_at": setting.updated_at.isoformat() if setting.updated_at else None
            }
        }), 200

    except Exception:
        db.session.rollback()
        app.logger.exception("Admin settings update failed")
        return jsonify({
            "success": False,
            "message": "Could not save website setting."
        }), 500

# SECURE AUTHENTICATION API
# =========================================================

def _auth_response(message, status_code=400):
    return jsonify({"success": False, "message": message}), status_code


def _log_auth_event(event_type, user=None, description=None):
    """Record authentication events without storing passwords or session IDs."""
    try:
        entry = ActivityLog(
            user_id=user.id if user else None,
            event_type=event_type,
            description=description,
            ip_address=(request.headers.get("X-Forwarded-For", request.remote_addr) or "")[:45],
            user_agent=(request.headers.get("User-Agent") or "")[:1000],
        )
        db.session.add(entry)
        db.session.commit()
    except Exception:
        db.session.rollback()
        app.logger.exception("Could not write authentication activity log")


@app.route("/api/auth/register", methods=["POST"])
def auth_register():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = data.get("password", "")

    if not name or len(name) > 120:
        return _auth_response("Please enter a valid name.")
    if not email or len(email) > 255 or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        return _auth_response("Please enter a valid email address.")
    if not isinstance(password, str) or len(password) < 8 or len(password) > 128:
        return _auth_response("Password must contain 8â€“128 characters.")

    try:
        existing = User.query.filter_by(email=email).first()
        if existing:
            return _auth_response("An account with this email already exists. Please log in.", 409)

        # Never accept role/status from the public registration request.
        user = User(
            name=name,
            email=email,
            password_hash=generate_password_hash(password),
            role="user",
            status="active",
        )
        db.session.add(user)
        db.session.flush()

        db.session.add(ActivityLog(
            user_id=user.id,
            event_type="account_registered",
            description="User account created.",
            ip_address=(request.headers.get("X-Forwarded-For", request.remote_addr) or "")[:45],
            user_agent=(request.headers.get("User-Agent") or "")[:1000],
        ))
        db.session.commit()
        return jsonify({
            "success": True,
            "message": "Account created successfully. Please log in.",
        }), 201
    except Exception:
        db.session.rollback()
        app.logger.exception("Registration failed")
        return _auth_response("We couldn't create your account right now. Please try again.", 500)


@app.route("/api/auth/login", methods=["POST"])
def auth_login():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip().lower()
    password = data.get("password", "")

    if not email or not isinstance(password, str) or not password:
        return _auth_response("Please enter your email and password.")

    try:
        user = User.query.filter_by(email=email).first()
        # Keep the response generic so the endpoint does not disclose account existence.
        if not user or not check_password_hash(user.password_hash, password):
            _log_auth_event("login_failed", user=user, description="Invalid login attempt.")
            return _auth_response("Incorrect email or password. Please try again.", 401)

        if user.status != "active":
            _log_auth_event("login_blocked", user=user, description="Login denied because the account is not active.")
            return _auth_response("This account is currently unavailable. Please contact support.", 403)

        session.clear()
        session["user_id"] = user.id
        session.permanent = True
        user.last_login_at = datetime.now(timezone.utc)
        db.session.add(ActivityLog(
            user_id=user.id,
            event_type="login_success",
            description="User signed in.",
            ip_address=(request.headers.get("X-Forwarded-For", request.remote_addr) or "")[:45],
            user_agent=(request.headers.get("User-Agent") or "")[:1000],
        ))
        db.session.commit()

        return jsonify({
            "success": True,
            "message": "Login successful.",
            "user": {"id": user.id, "name": user.name, "email": user.email, "role": user.role},
        }), 200
    except Exception:
        db.session.rollback()
        app.logger.exception("Login failed")
        return _auth_response("We couldn't sign you in right now. Please try again.", 500)


@app.route("/api/auth/me", methods=["GET"])
def auth_me():
    user_id = session.get("user_id")
    if not user_id:
        return _auth_response("Authentication required.", 401)

    user = db.session.get(User, user_id)
    if not user or user.status != "active":
        session.clear()
        return _auth_response("This account is currently unavailable. Please log in again.", 401)

    return jsonify({
        "success": True,
        "user": {"id": user.id, "name": user.name, "email": user.email, "role": user.role},
    }), 200


@app.route("/api/auth/logout", methods=["POST"])
def auth_logout():
    user_id = session.get("user_id")
    user = db.session.get(User, user_id) if user_id else None
    if user:
        _log_auth_event("logout", user=user, description="User signed out.")
    session.clear()
    response = jsonify({"success": True, "message": "Logged out."})
    response.delete_cookie(
        app.config.get("SESSION_COOKIE_NAME", "session"),
        path="/",
        secure=app.config["SESSION_COOKIE_SECURE"],
        httponly=True,
        samesite="None",
    )
    return response, 200


# =========================================================
# HOME
# =========================================================

@app.route(
    "/",
    methods=["GET"]
)
def home():

    return jsonify({

        "message":
            "Talent Vector AI Backend is running!",

        "status":
            "success",

        "ai":
            "enabled"
            if gemini_client
            else
            "not configured"
    })


# =========================================================
# DATABASE CONNECTION CHECK
# =========================================================

@app.route("/api/health/database", methods=["GET"])
def database_health():
    """Return a safe database status without exposing credentials."""
    if not DATABASE_CONFIGURED:
        return jsonify({"status": "not_configured", "database": "PostgreSQL"}), 503

    try:
        db.session.execute(text("SELECT 1"))
        return jsonify({"status": "connected", "database": "PostgreSQL"}), 200
    except Exception:
        db.session.rollback()
        app.logger.exception("Database health check failed")
        return jsonify({"status": "unavailable", "database": "PostgreSQL"}), 503


# =========================================================

# =========================================================
# RESUME UPLOAD API
# =========================================================

@app.route("/api/upload-resume", methods=["POST"])
@login_required
def upload_resume():

    if "resume" not in request.files:
        return jsonify({
            "success": False,
            "message": "No resume file received."
        }), 400

    file = request.files["resume"]

    if file.filename == "":
        return jsonify({
            "success": False,
            "message": "No file selected."
        }), 400

    if not allowed_file(file.filename):
        return jsonify({
            "success": False,
            "message": "Only PDF, DOC and DOCX files are allowed."
        }), 400

    original_filename = file.filename
    safe_filename = secure_filename(original_filename)

    if not safe_filename:
        return jsonify({
            "success": False,
            "message": "Invalid filename."
        }), 400

    stored_filename = f"{uuid.uuid4().hex}_{safe_filename}"

    upload_folder = app.config["UPLOAD_FOLDER"]
    os.makedirs(upload_folder, exist_ok=True)

    file_path = os.path.join(upload_folder, stored_filename)

    try:
        file.save(file_path)

        resume_text = extract_resume_text(file_path)

        print("Extracted resume text length:", len(resume_text))

        if not resume_text or not resume_text.strip():

            if os.path.exists(file_path):
                os.remove(file_path)

            return jsonify({
                "success": False,
                "message": "Could not extract text from the resume. Please upload a text-based PDF, DOC or DOCX file."
            }), 400

        # Existing AI analysis
        analysis = analyze_resume(resume_text)

        # Save database records for logged-in users
        user_id = session.get("user_id")
        database_saved = False

        if user_id:

            user = db.session.get(User, user_id)

            if not user or user.status != "active":
                session.clear()

                if os.path.exists(file_path):
                    os.remove(file_path)

                return jsonify({
                    "success": False,
                    "message": "Your account is unavailable. Please log in again."
                }), 401

            resume = Resume(
                user_id=user.id,
                original_filename=original_filename[:255],
                stored_filename=stored_filename,
                storage_path=file_path,
                file_type=os.path.splitext(safe_filename)[1].lower().replace(".", ""),
                file_size=os.path.getsize(file_path)
            )

            db.session.add(resume)
            db.session.flush()

            resume_analysis = ResumeAnalysis(
                user_id=user.id,
                resume_id=resume.id,
                result_json=analysis,
                status="completed"
            )

            db.session.add(resume_analysis)

            # Log successful resume upload
            db.session.add(ActivityLog(
                user_id=user.id,
                event_type="resume_uploaded",
                description="Resume uploaded and analyzed successfully.",
                ip_address=request.remote_addr,
                user_agent=request.headers.get("User-Agent"),
                metadata_json={
                    "resume_id": resume.id,
                    "filename": original_filename[:255],
                    "file_type": resume.file_type
                }
            ))

            db.session.commit()

            database_saved = True

        return jsonify({
            "success": True,
            "message": "Resume uploaded and analyzed successfully.",
            "filename": original_filename,
            "analysis": analysis,
            "database_saved": database_saved
        }), 200

    except Exception as error:

        db.session.rollback()

        if os.path.exists(file_path):
            try:
                os.remove(file_path)
            except OSError:
                app.logger.exception("Could not remove failed resume upload.")

        app.logger.exception(
            "Resume upload or analysis failed: %s",
            repr(error)
        )

        return jsonify({
            "success": False,
            "message": "Could not analyze or save the resume."
        }), 500

# =========================================================
# START SERVER
# =========================================================

if __name__ == "__main__":

    app.run(
        host="127.0.0.1",
        port=5000,
        debug=True
    )

