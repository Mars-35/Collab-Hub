"""Idempotent database seeder + ChromaDB embedding index builder."""
from sqlalchemy.orm import Session

from app.auth import get_password_hash
from app.models import Endorsement, Message, Project, User
from app.vector_engine import sync_students_index

STUDENT_SEEDS = [
    {
        "name": "Alex Chen", "email": "alex.chen@mit.edu", "major": "Computer Science", "uni": "MIT",
        "skills": ["React", "TypeScript", "Node.js", "GraphQL", "Tailwind CSS"],
        "bio": "Full-stack web engineer specializing in scalable React dashboards and real-time APIs."
    },
    {
        "name": "Sophia Rodriguez", "email": "s.rodriguez@stanford.edu", "major": "Artificial Intelligence", "uni": "Stanford",
        "skills": ["Python", "PyTorch", "NLP", "FastAPI", "LangChain", "LangGraph", "RAG"],
        "bio": "AI researcher passionate about RAG pipelines, fine-tuning LLMs, and multi-agent systems."
    },
    {
        "name": "Marcus Vance", "email": "marcus.vance@berkeley.edu", "major": "Electrical Engineering & CS", "uni": "UC Berkeley",
        "skills": ["C++", "Python", "Docker", "PostgreSQL", "pgvector", "Microservices"],
        "bio": "Backend systems architect obsessed with low-latency database queries and vector index tuning."
    },
    {
        "name": "Elena Rostova", "email": "elena.r@cmu.edu", "major": "Human-Computer Interaction", "uni": "Carnegie Mellon",
        "skills": ["Figma", "UI/UX", "CSS", "React", "Design Systems"],
        "bio": "UI/UX product designer creating clean glassmorphic interfaces and interactive prototypes."
    },
]

EXPANSION_NAMES = [
    ("Liam", "Smith"), ("Emma", "Johnson"), ("Noah", "Williams"), ("Olivia", "Brown"),
    ("James", "Jones"), ("Ava", "Garcia"), ("Benjamin", "Miller"), ("Sophia", "Davis"),
    ("Lucas", "Rodriguez"), ("Mia", "Martinez"), ("Ethan", "Hernandez"), ("Harper", "Lopez"),
    ("Alexander", "Gonzalez"), ("Evelyn", "Wilson"), ("Henry", "Anderson"), ("Abigail", "Thomas"),
    ("Daniel", "Taylor"), ("Emily", "Moore"), ("Michael", "Jackson"), ("Elizabeth", "Martin"),
    ("Jackson", "Lee"), ("Sofia", "Perez"), ("Sebastian", "Thompson"), ("Avery", "White"),
    ("Jack", "Harris"), ("Ella", "Sanchez"), ("Owen", "Clark"), ("Scarlett", "Ramirez"),
    ("Theodore", "Lewis"), ("Grace", "Robinson"), ("Wyatt", "Walker"), ("Chloe", "Young"),
    ("Matthew", "Allen"), ("Camila", "King"), ("Luke", "Wright"), ("Penelope", "Scott"),
    ("Asher", "Torres"), ("Riley", "Nguyen"), ("Carter", "Hill"), ("Layla", "Flores"),
    ("Julian", "Green"), ("Nora", "Adams"), ("Grayson", "Nelson"), ("Zoey", "Baker"),
]


def seed_database(db: Session) -> None:
    if db.query(User).count() >= 5:
        _ensure_vector_index(db)
        return

    demo_pw = get_password_hash("password123")
    created_students = []

    for seed in STUDENT_SEEDS:
        u = User(
            email=seed["email"],
            password_hash=demo_pw,
            full_name=seed["name"],
            role="student",
            major=seed["major"],
            university=seed["uni"],
            skills=seed["skills"],
            availability="Available",
            bio=seed["bio"],
        )
        db.add(u)
        db.flush()
        created_students.append(u)

    majors = ["Computer Science", "Artificial Intelligence", "Software Engineering", "Data Science", "Electrical Engineering"]
    unis = ["MIT", "Stanford", "UC Berkeley", "Carnegie Mellon", "Georgia Tech", "IIT Bombay", "ETH Zurich"]
    skills_pool = [
        ["React", "Node.js", "PostgreSQL"],
        ["Python", "FastAPI", "Docker", "Microservices"],
        ["PyTorch", "NLP", "LangChain", "RAG"],
        ["TypeScript", "Next.js", "UI/UX", "CSS"],
        ["Python", "LangGraph", "OpenAI", "FastAPI"],
    ]

    for idx, (fn, ln) in enumerate(EXPANSION_NAMES):
        major = majors[idx % len(majors)]
        uni = unis[idx % len(unis)]
        skills = skills_pool[idx % len(skills_pool)]
        u = User(
            email=f"{fn.lower()}.{ln.lower()}{idx}@university.edu",
            password_hash=demo_pw,
            full_name=f"{fn} {ln}",
            role="student",
            major=major,
            university=uni,
            skills=skills,
            availability="Available" if idx % 2 == 0 else "Open for Team",
            bio=f"{major} student at {uni} building practical software with {', '.join(skills[:3])}.",
        )
        db.add(u)

    recruiter = User(
        email="recruiter@techscout.com",
        password_hash=get_password_hash("recruiter123"),
        full_name="Sarah Jenkins (Senior Talent Scout)",
        role="recruiter",
        major="Talent Acquisition",
        university="Global Tech Scouting",
        skills=["Talent Scouting", "Tech Hiring"],
        availability="Recruiting",
        bio="Technical recruiter scouting verified student builders.",
    )
    db.add(recruiter)
    db.flush()

    alex, sophia, marcus, elena = created_students[:4]

    p1 = Project(
        title="CollabHub RAG & Agent Matchmaker",
        description="Semantic matching platform using FastAPI, ChromaDB vectors, LangChain RAG, and LangGraph team assembly.",
        required_skills=["Python", "FastAPI", "RAG", "LangGraph", "React"],
        domain="AI/ML",
        team_size=4,
        current_team=3,
        status="Completed",
        creator_id=alex.id,
        creator_name=alex.full_name,
        members=[alex.id, sophia.id, marcus.id],
    )
    p2 = Project(
        title="Quantum Campus UI Kit",
        description="Lightweight HTML/CSS design system for dark-mode student dashboards and accessibility.",
        required_skills=["UI/UX", "CSS", "Figma", "React"],
        domain="Web Dev",
        team_size=4,
        current_team=2,
        status="Recruiting",
        creator_id=elena.id,
        creator_name=elena.full_name,
        members=[elena.id, alex.id],
    )
    p3 = Project(
        title="Autonomous Study Planner Agent",
        description="Multi-step LangGraph agent that turns syllabus PDFs into weekly study milestones and quiz checks.",
        required_skills=["Python", "LangGraph", "NLP", "FastAPI"],
        domain="AI/ML",
        team_size=3,
        current_team=1,
        status="In Progress",
        creator_id=sophia.id,
        creator_name=sophia.full_name,
        members=[sophia.id],
    )
    db.add_all([p1, p2, p3])
    db.flush()

    db.add_all([
        Endorsement(
            endorser_id=alex.id,
            endorser_name=alex.full_name,
            recipient_id=sophia.id,
            project_id=p1.id,
            skill_endorsed="RAG",
            comment="Built grounded RAG retrieval and LangGraph flow cleanly.",
        ),
        Endorsement(
            endorser_id=sophia.id,
            endorser_name=sophia.full_name,
            recipient_id=alex.id,
            project_id=p1.id,
            skill_endorsed="React",
            comment="Shipped fast, clean UI and smooth API integration.",
        ),
        Endorsement(
            endorser_id=alex.id,
            endorser_name=alex.full_name,
            recipient_id=marcus.id,
            project_id=p1.id,
            skill_endorsed="Docker",
            comment="Set up solid database and container pipeline.",
        ),
    ])

    db.add(Message(
        sender_id=alex.id,
        sender_name=alex.full_name,
        recipient_id=None,
        project_id=None,
        content="Welcome to CollabHub! Try the AI Matchmaker or LangGraph Team Builder to find teammates.",
        links=["http://127.0.0.1:8000/docs"],
    ))

    db.commit()
    _ensure_vector_index(db)


def _ensure_vector_index(db: Session) -> None:
    students = db.query(User).filter(User.role != "recruiter").all()
    payload = [
        {
            "id": u.id,
            "full_name": u.full_name,
            "major": u.major,
            "university": u.university,
            "skills": u.skills or [],
            "availability": u.availability,
            "bio": u.bio,
        }
        for u in students
    ]
    sync_students_index(payload)
