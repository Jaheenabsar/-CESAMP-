import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express, { type NextFunction, type Request, type Response } from "express";
import dotenv from "dotenv";

dotenv.config();

type Role = "admin" | "faculty" | "organizer" | "participant" | "judge";

interface UserRecord {
  id: number;
  fullName: string;
  email: string;
  passwordHash: string;
  role: Role;
  department: string;
  phone: string;
  isApproved: boolean;
  isActive: boolean;
  createdAt: string;
}

interface CategoryRecord {
  id: number;
  name: string;
  icon: string;
  color: string;
  description: string;
}

interface EventRecord {
  id: number;
  title: string;
  slug: string;
  description: string;
  categoryId: number;
  eventType: string;
  organizerId: number;
  facultyId: number | null;
  venue: string;
  eventDate: string;
  eventTime: string;
  maxParticipants: number;
  teamEvent: boolean;
  fees: number;
  rules: string;
  prizes: string;
  image: string;
  status: "pending" | "active" | "completed" | "cancelled";
  isFeatured: boolean;
  createdAt: string;
}

interface RegistrationRecord {
  id: number;
  eventId: number;
  participantId: number;
  teamName: string | null;
  regNumber: string;
  status: "pending" | "approved" | "rejected" | "waitlist" | "cancelled";
  paymentStatus: "free" | "paid" | "pending";
  paymentAmount: number;
  paymentRef: string | null;
  registeredAt: string;
}

interface AttendanceRecord {
  id: number;
  eventId: number;
  participantId: number;
  registrationId: number;
  checkInTime: string;
  markedBy: number;
}

interface ResultRecord {
  id: number;
  eventId: number;
  participantId: number;
  registrationId: number;
  rank: number;
  score: number;
  remarks: string;
  addedBy: number;
  createdAt: string;
}

interface AnnouncementRecord {
  id: number;
  title: string;
  message: string;
  postedBy: number;
  targetRole: "all" | "participant" | "organizer" | "faculty";
  createdAt: string;
}

interface NotificationRecord {
  id: number;
  userId: number;
  title: string;
  message: string;
  type: "info" | "success" | "warning" | "error";
  isRead: boolean;
  createdAt: string;
}

interface FeedbackRecord {
  id: number;
  eventId: number;
  participantId: number;
  rating: number;
  comments: string;
  createdAt: string;
}

interface EventJudgeRecord {
  id: number;
  eventId: number;
  judgeId: number;
  assignedAt: string;
}

interface DatabaseSchema {
  nextId: {
    users: number;
    categories: number;
    events: number;
    registrations: number;
    attendance: number;
    results: number;
    announcements: number;
    notifications: number;
    feedback: number;
    eventJudges: number;
  };
  users: UserRecord[];
  categories: CategoryRecord[];
  events: EventRecord[];
  registrations: RegistrationRecord[];
  attendance: AttendanceRecord[];
  results: ResultRecord[];
  announcements: AnnouncementRecord[];
  notifications: NotificationRecord[];
  feedback: FeedbackRecord[];
  eventJudges: EventJudgeRecord[];
}

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "campus_db.json");
const TOKEN_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");

const EVENT_IMAGES = [
  "/assets/aistudio/techfest1_64892a0d.jpg",
  "/assets/aistudio/cultural1_687e3b4c.jpg",
  "/assets/aistudio/seminar1_ff20a7cd.jpg",
  "/assets/aistudio/workshop1_fed6d052.jpg",
  "/assets/aistudio/sports1_6a0b4bee.jpg",
  "/assets/aistudio/conference1_60d98252.jpg",
  "/assets/aistudio/stage1_75226c54.jpg",
  "/assets/aistudio/music1_9c07acd1.jpg",
];

const GALLERY_IMAGES = [
  "/assets/aistudio/event1_4322a92b.jpg",
  "/assets/aistudio/event2_514b070d.jpg",
  "/assets/aistudio/event3_b1b37888.jpg",
  "/assets/aistudio/college1_1c188aab.jpg",
  "/assets/aistudio/college2_68f0278f.jpg",
  "/assets/aistudio/students1_8b467c9d.jpg",
  "/assets/aistudio/students2_e68d0992.jpg",
  "/assets/aistudio/conference1_60d98252.jpg",
];

function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plain, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(plain: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(plain, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signToken(payload: { uid: number; role: Role; exp: number }): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", TOKEN_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): { uid: number; role: Role; exp: number } | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", TOKEN_SECRET).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as {
      uid: number;
      role: Role;
      exp: number;
    };
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function seedDatabase(): DatabaseSchema {
  const demoPasswordHash = hashPassword("password");
  const now = new Date().toISOString();
  return {
    nextId: {
      users: 6,
      categories: 7,
      events: 7,
      registrations: 3,
      attendance: 1,
      results: 1,
      announcements: 2,
      notifications: 5,
      feedback: 2,
      eventJudges: 2,
    },
    users: [
      {
        id: 1,
        fullName: "Super Admin",
        email: "admin@college.edu",
        passwordHash: demoPasswordHash,
        role: "admin",
        department: "Administration",
        phone: "+91 9800000001",
        isApproved: true,
        isActive: true,
        createdAt: now,
      },
      {
        id: 2,
        fullName: "Dr. Ramesh Kumar",
        email: "faculty@college.edu",
        passwordHash: demoPasswordHash,
        role: "faculty",
        department: "Computer Science",
        phone: "+91 9800000002",
        isApproved: true,
        isActive: true,
        createdAt: now,
      },
      {
        id: 3,
        fullName: "Arjun Sharma",
        email: "organizer@college.edu",
        passwordHash: demoPasswordHash,
        role: "organizer",
        department: "Computer Science",
        phone: "+91 9800000003",
        isApproved: true,
        isActive: true,
        createdAt: now,
      },
      {
        id: 4,
        fullName: "Priya Patel",
        email: "participant@college.edu",
        passwordHash: demoPasswordHash,
        role: "participant",
        department: "Electronics",
        phone: "+91 9800000004",
        isApproved: true,
        isActive: true,
        createdAt: now,
      },
      {
        id: 5,
        fullName: "Prof. Meera Nair",
        email: "judge@college.edu",
        passwordHash: demoPasswordHash,
        role: "judge",
        department: "Information Technology",
        phone: "+91 9800000005",
        isApproved: true,
        isActive: true,
        createdAt: now,
      },
    ],
    categories: [
      { id: 1, name: "Technical", icon: "code", color: "#4cc9f0", description: "Coding, hackathons, tech competitions" },
      { id: 2, name: "Cultural", icon: "music", color: "#f72585", description: "Dance, drama, music, art events" },
      { id: 3, name: "Sports", icon: "trophy", color: "#06d6a0", description: "Athletic and sports competitions" },
      { id: 4, name: "Workshop", icon: "wrench", color: "#ffd166", description: "Skill-building workshops" },
      { id: 5, name: "Seminar", icon: "presentation", color: "#a8dadc", description: "Educational seminars and talks" },
      { id: 6, name: "Hackathon", icon: "cpu", color: "#c77dff", description: "Coding marathons and innovation challenges" },
    ],
    events: [
      {
        id: 1,
        title: "National Hackathon 2026",
        slug: "national-hackathon-2026",
        description: "A 24-hour coding marathon to solve real-world campus and civic sustainability challenges with mentorship from industry engineers.",
        categoryId: 6,
        eventType: "hackathon",
        organizerId: 3,
        facultyId: 2,
        venue: "Main Auditorium",
        eventDate: "2026-04-15",
        eventTime: "09:00",
        maxParticipants: 200,
        teamEvent: true,
        fees: 0,
        rules: "Teams of 2-4 students. All code must be written during the 24-hour sprint.",
        prizes: "1st Place: ₹50,000 · 2nd Place: ₹25,000 · Best UI: ₹10,000",
        image: EVENT_IMAGES[0],
        status: "active",
        isFeatured: true,
        createdAt: now,
      },
      {
        id: 2,
        title: "Cultural Fiesta 2026",
        slug: "cultural-fiesta-2026",
        description: "Annual cultural extravaganza showcasing classical and contemporary dance, live bands, theatre, and visual arts across campus.",
        categoryId: 2,
        eventType: "cultural",
        organizerId: 3,
        facultyId: 2,
        venue: "Open Air Theatre",
        eventDate: "2026-04-20",
        eventTime: "18:00",
        maxParticipants: 500,
        teamEvent: false,
        fees: 50,
        rules: "Valid college ID required at the gate. Soundtracks must be submitted 48 hours prior.",
        prizes: "Rolling Trophy + ₹30,000 prize pool",
        image: EVENT_IMAGES[1],
        status: "active",
        isFeatured: true,
        createdAt: now,
      },
      {
        id: 3,
        title: "TechTalk Seminar: Distributed Systems",
        slug: "techtalk-seminar",
        description: "Industry architects share practical lessons on fault-tolerant backend engineering, observability, and cloud deployment.",
        categoryId: 5,
        eventType: "seminar",
        organizerId: 3,
        facultyId: 2,
        venue: "Seminar Hall A",
        eventDate: "2026-04-25",
        eventTime: "10:00",
        maxParticipants: 150,
        teamEvent: false,
        fees: 0,
        rules: "Open to all departments. Attendance certificates provided.",
        prizes: "Certificate of Participation",
        image: EVENT_IMAGES[2],
        status: "active",
        isFeatured: true,
        createdAt: now,
      },
      {
        id: 4,
        title: "Full-Stack Flask & API Workshop",
        slug: "fullstack-flask-workshop",
        description: "Hands-on lab building REST services, database schemas, authentication, and GitHub deployment pipelines.",
        categoryId: 4,
        eventType: "workshop",
        organizerId: 3,
        facultyId: 2,
        venue: "Innovation Lab 3",
        eventDate: "2026-05-02",
        eventTime: "14:00",
        maxParticipants: 80,
        teamEvent: false,
        fees: 100,
        rules: "Bring your own laptop with Python 3.11+ and Git installed.",
        prizes: "Verified Workshop Completion Badge",
        image: EVENT_IMAGES[3],
        status: "active",
        isFeatured: false,
        createdAt: now,
      },
      {
        id: 5,
        title: "Inter-Department Athletics Meet",
        slug: "inter-dept-athletics",
        description: "Track and field championships featuring 100m sprint, 4x100m relay, long jump, and badminton finals.",
        categoryId: 3,
        eventType: "sports",
        organizerId: 3,
        facultyId: 2,
        venue: "University Stadium",
        eventDate: "2026-05-08",
        eventTime: "07:30",
        maxParticipants: 240,
        teamEvent: true,
        fees: 0,
        rules: "Standard inter-collegiate athletics rules apply. Sports attire mandatory.",
        prizes: "Gold, Silver & Bronze Medals + Department Cup",
        image: EVENT_IMAGES[4],
        status: "active",
        isFeatured: false,
        createdAt: now,
      },
      {
        id: 6,
        title: "AI & Robotics Summit Proposal",
        slug: "ai-robotics-summit",
        description: "Proposed autumn symposium on autonomous robotics, embedded sensors, and student research poster demos.",
        categoryId: 1,
        eventType: "technical",
        organizerId: 3,
        facultyId: null,
        venue: "Conference Center",
        eventDate: "2026-05-19",
        eventTime: "09:30",
        maxParticipants: 180,
        teamEvent: false,
        fees: 0,
        rules: "Pending faculty coordinator approval.",
        prizes: "Best Student Paper Award",
        image: EVENT_IMAGES[5],
        status: "pending",
        isFeatured: false,
        createdAt: now,
      },
    ],
    registrations: [
      {
        id: 1,
        eventId: 1,
        participantId: 4,
        teamName: "Circuit Breakers",
        regNumber: "EMS-2026-E1-P4-4821",
        status: "approved",
        paymentStatus: "free",
        paymentAmount: 0,
        paymentRef: null,
        registeredAt: now,
      },
      {
        id: 2,
        eventId: 2,
        participantId: 4,
        teamName: null,
        regNumber: "EMS-2026-E2-P4-7390",
        status: "approved",
        paymentStatus: "paid",
        paymentAmount: 50,
        paymentRef: "UPI-994021",
        registeredAt: now,
      },
    ],
    attendance: [],
    results: [],
    announcements: [
      {
        id: 1,
        title: "Hackathon Check-In Opens at 8:00 AM",
        message: "All registered teams for National Hackathon 2026 should bring their digital entry pass to Main Auditorium Desk A.",
        postedBy: 2,
        targetRole: "all",
        createdAt: now,
      },
    ],
    notifications: [
      {
        id: 1,
        userId: 4,
        title: "Entry Pass Issued",
        message: "Your pass EMS-2026-E1-P4-4821 for National Hackathon 2026 is ready.",
        type: "success",
        isRead: false,
        createdAt: now,
      },
      {
        id: 2,
        userId: 2,
        title: "Event Pending Review",
        message: "AI & Robotics Summit Proposal is waiting for faculty review.",
        type: "info",
        isRead: false,
        createdAt: now,
      },
      {
        id: 3,
        userId: 1,
        title: "Platform Ready",
        message: "CESAMP semester portal initialized with 6 campus events.",
        type: "info",
        isRead: false,
        createdAt: now,
      },
      {
        id: 4,
        userId: 3,
        title: "Registrations Growing",
        message: "2 participants are already registered across your active events.",
        type: "success",
        isRead: false,
        createdAt: now,
      },
    ],
    feedback: [
      {
        id: 1,
        eventId: 1,
        participantId: 4,
        rating: 5,
        comments: "Super clear problem statements and great mentor lineup last year.",
        createdAt: now,
      },
    ],
    eventJudges: [
      {
        id: 1,
        eventId: 1,
        judgeId: 5,
        assignedAt: now,
      },
    ],
  };
}

function loadDb(): DatabaseSchema {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const seeded = seedDatabase();
    fs.writeFileSync(DB_FILE, JSON.stringify(seeded, null, 2), "utf8");
    return seeded;
  }
  const raw = fs.readFileSync(DB_FILE, "utf8");
  return JSON.parse(raw) as DatabaseSchema;
}

function saveDb(db: DatabaseSchema): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf8");
}

function addNotification(
  db: DatabaseSchema,
  userId: number,
  title: string,
  message: string,
  type: "info" | "success" | "warning" | "error" = "info",
): void {
  db.notifications.unshift({
    id: db.nextId.notifications++,
    userId,
    title,
    message,
    type,
    isRead: false,
    createdAt: new Date().toISOString(),
  });
}

interface AuthedRequest extends Request {
  user?: UserRecord;
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header && header.startsWith("Bearer ")) {
    const token = header.slice(7).trim();
    const payload = verifyToken(token);
    if (payload) {
      const db = loadDb();
      const user = db.users.find((u) => u.id === payload.uid && u.isActive);
      if (user) req.user = user;
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  optionalAuth(req, res, () => {
    if (!req.user) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    next();
  });
}

function requireRoles(...roles: Role[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    requireAuth(req, res, () => {
      if (!req.user || !roles.includes(req.user.role)) {
        res.status(403).json({ error: "Access denied for your role" });
        return;
      }
      next();
    });
  };
}

function sanitizeUser(u: UserRecord) {
  return {
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    role: u.role,
    department: u.department,
    phone: u.phone,
    isApproved: u.isApproved,
    isActive: u.isActive,
    createdAt: u.createdAt,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json());
  app.use("/assets", express.static(path.resolve(process.cwd(), "public/assets")));

  // ------------------------------------------------------------------ Overview
  app.get("/api/overview", (_req, res) => {
    const db = loadDb();
    const activeEvents = db.events.filter((e) => e.status === "active");
    const featured = activeEvents
      .filter((e) => e.isFeatured)
      .slice(0, 6)
      .map((ev) => {
        const cat = db.categories.find((c) => c.id === ev.categoryId);
        const regCount = db.registrations.filter((r) => r.eventId === ev.id && r.status !== "cancelled").length;
        return {
          ...ev,
          categoryName: cat?.name || "General",
          categoryColor: cat?.color || "#6c63ff",
          regCount,
        };
      });
    const totalParticipants = db.users.filter((u) => u.role === "participant" && u.isApproved).length;
    res.json({
      featured,
      categories: db.categories,
      gallery: GALLERY_IMAGES,
      stats: {
        activeEvents: activeEvents.length,
        participants: totalParticipants,
        categories: db.categories.length,
        registrations: db.registrations.filter((r) => r.status !== "cancelled").length,
      },
    });
  });

  // -------------------------------------------------------------- Public Events
  app.get("/api/events", (req, res) => {
    const db = loadDb();
    const cat = Number(req.query.cat || 0);
    const type = String(req.query.type || "").trim().toLowerCase();
    const q = String(req.query.q || "").trim().toLowerCase();

    const filtered = db.events
      .filter((e) => e.status === "active")
      .filter((e) => (!cat ? true : e.categoryId === cat))
      .filter((e) => (!type ? true : e.eventType.toLowerCase() === type))
      .filter((e) =>
        !q
          ? true
          : e.title.toLowerCase().includes(q) ||
            e.description.toLowerCase().includes(q) ||
            e.venue.toLowerCase().includes(q),
      )
      .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || a.eventDate.localeCompare(b.eventDate))
      .map((ev) => {
        const catObj = db.categories.find((c) => c.id === ev.categoryId);
        const regCount = db.registrations.filter((r) => r.eventId === ev.id && r.status !== "cancelled").length;
        return {
          ...ev,
          categoryName: catObj?.name || "General",
          categoryColor: catObj?.color || "#6c63ff",
          regCount,
        };
      });

    res.json({ events: filtered, categories: db.categories });
  });

  app.get("/api/events/:id", optionalAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const id = Number(req.params.id);
    const ev = db.events.find((e) => e.id === id);
    if (!ev) {
      res.status(404).json({ error: "Event not found" });
      return;
    }
    const cat = db.categories.find((c) => c.id === ev.categoryId);
    const org = db.users.find((u) => u.id === ev.organizerId);
    const regCount = db.registrations.filter((r) => r.eventId === ev.id && r.status !== "cancelled").length;
    const myRegistration = req.user
      ? db.registrations.find(
          (r) => r.eventId === ev.id && r.participantId === req.user!.id && r.status !== "cancelled",
        ) || null
      : null;
    const feedbacks = db.feedback
      .filter((f) => f.eventId === ev.id)
      .map((f) => ({
        ...f,
        authorName: db.users.find((u) => u.id === f.participantId)?.fullName || "Student",
      }));

    res.json({
      event: {
        ...ev,
        categoryName: cat?.name || "General",
        categoryColor: cat?.color || "#6c63ff",
        organizerName: org?.fullName || "Campus Organizer",
        regCount,
      },
      myRegistration,
      feedbacks,
    });
  });

  // ---------------------------------------------------------------------- Auth
  app.post("/api/auth/login", (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const db = loadDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email && u.isActive);
    if (!user) {
      res.status(401).json({ error: "No active account found with this email." });
      return;
    }
    if (!user.isApproved && user.role !== "admin") {
      res.status(403).json({ error: "Your account is pending admin approval." });
      return;
    }
    if (!verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: "Invalid password. Please try again." });
      return;
    }
    addNotification(db, user.id, "Login Successful", `Welcome back, ${user.fullName}.`, "success");
    saveDb(db);
    const token = signToken({ uid: user.id, role: user.role, exp: Date.now() + 1000 * 60 * 60 * 12 });
    res.json({ token, user: sanitizeUser(user) });
  });

  app.post("/api/auth/register", (req, res) => {
    const fullName = String(req.body?.fullName || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const role = String(req.body?.role || "participant") as Role;
    const department = String(req.body?.department || "").trim();
    const phone = String(req.body?.phone || "").trim();

    if (fullName.length < 3) {
      res.status(400).json({ error: "Full name must be at least 3 characters." });
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      res.status(400).json({ error: "Please enter a valid email address." });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: "Password must be at least 6 characters." });
      return;
    }
    if (!["participant", "organizer", "faculty", "judge"].includes(role)) {
      res.status(400).json({ error: "Invalid role selected." });
      return;
    }

    const db = loadDb();
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({ error: "An account with this email already exists." });
      return;
    }

    const isApproved = role === "participant";
    const newUser: UserRecord = {
      id: db.nextId.users++,
      fullName,
      email,
      passwordHash: hashPassword(password),
      role,
      department,
      phone,
      isApproved,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    db.users.push(newUser);

    if (!isApproved) {
      const admin = db.users.find((u) => u.role === "admin");
      if (admin) {
        addNotification(
          db,
          admin.id,
          "New User Registration",
          `${fullName} registered as ${role} and needs approval.`,
          "info",
        );
      }
    }
    saveDb(db);
    res.status(201).json({
      message: isApproved
        ? "Account created! You can now sign in."
        : "Account created! Please wait for admin approval before signing in.",
      requiresApproval: !isApproved,
      user: sanitizeUser(newUser),
    });
  });

  app.get("/api/auth/me", requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: sanitizeUser(req.user!) });
  });

  // ------------------------------------------------------------- Notifications
  app.get("/api/notifications", requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const items = db.notifications.filter((n) => n.userId === req.user!.id).slice(0, 50);
    const unreadCount = items.filter((n) => !n.isRead).length;
    res.json({ items, unreadCount });
  });

  app.post("/api/notifications/mark-read", requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    for (const n of db.notifications) {
      if (n.userId === req.user!.id) n.isRead = true;
    }
    saveDb(db);
    res.json({ ok: true });
  });

  // ------------------------------------------------------- Event Registrations
  app.post("/api/events/:id/register", requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const eventId = Number(req.params.id);
    const ev = db.events.find((e) => e.id === eventId && e.status === "active");
    if (!ev) {
      res.status(404).json({ error: "Event is not open for registration." });
      return;
    }
    const existing = db.registrations.find(
      (r) => r.eventId === eventId && r.participantId === req.user!.id && r.status !== "cancelled",
    );
    if (existing) {
      res.status(409).json({ error: "You are already registered for this event." });
      return;
    }
    const activeCount = db.registrations.filter((r) => r.eventId === eventId && r.status !== "cancelled").length;
    const status = activeCount >= ev.maxParticipants ? "waitlist" : "approved";
    const regNumber = `EMS-${new Date().getFullYear()}-E${eventId}-P${req.user!.id}-${Math.floor(1000 + Math.random() * 9000)}`;
    const teamName = String(req.body?.teamName || "").trim() || null;
    const paymentRef = ev.fees > 0 ? String(req.body?.paymentRef || `UPI-${regNumber.slice(-6)}`).trim() : null;

    const reg: RegistrationRecord = {
      id: db.nextId.registrations++,
      eventId,
      participantId: req.user!.id,
      teamName,
      regNumber,
      status,
      paymentStatus: ev.fees > 0 ? "paid" : "free",
      paymentAmount: ev.fees,
      paymentRef,
      registeredAt: new Date().toISOString(),
    };
    db.registrations.push(reg);
    addNotification(
      db,
      req.user!.id,
      status === "approved" ? "Registration Confirmed" : "Added to Waitlist",
      `Pass ${regNumber} issued for ${ev.title}.`,
      status === "approved" ? "success" : "warning",
    );
    saveDb(db);
    res.status(201).json({ registration: reg });
  });

  app.post("/api/registrations/:id/cancel", requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const regId = Number(req.params.id);
    const reg = db.registrations.find((r) => r.id === regId);
    if (!reg || reg.participantId !== req.user!.id) {
      res.status(404).json({ error: "Registration not found." });
      return;
    }
    reg.status = "cancelled";
    saveDb(db);
    res.json({ ok: true });
  });

  app.post("/api/events/:id/feedback", requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const eventId = Number(req.params.id);
    const rating = Math.max(1, Math.min(5, Number(req.body?.rating || 5)));
    const comments = String(req.body?.comments || "").trim();
    if (!comments) {
      res.status(400).json({ error: "Feedback comments are required." });
      return;
    }
    const fb: FeedbackRecord = {
      id: db.nextId.feedback++,
      eventId,
      participantId: req.user!.id,
      rating,
      comments,
      createdAt: new Date().toISOString(),
    };
    db.feedback.unshift(fb);
    saveDb(db);
    res.status(201).json({ feedback: { ...fb, authorName: req.user!.fullName } });
  });

  // ----------------------------------------------------- Participant Dashboard
  app.get("/api/participant/dashboard", requireRoles("participant", "judge", "admin"), (req: AuthedRequest, res) => {
    const db = loadDb();
    const uid = req.user!.id;
    const registrations = db.registrations
      .filter((r) => r.participantId === uid)
      .map((r) => {
        const ev = db.events.find((e) => e.id === r.eventId);
        return {
          ...r,
          eventTitle: ev?.title || "Event",
          eventDate: ev?.eventDate || "",
          eventTime: ev?.eventTime || "",
          venue: ev?.venue || "TBA",
          checkedIn: db.attendance.some((a) => a.registrationId === r.id),
        };
      });
    const results = db.results
      .filter((resItem) => resItem.participantId === uid)
      .map((resItem) => ({
        ...resItem,
        eventTitle: db.events.find((e) => e.id === resItem.eventId)?.title || "Event",
      }));
    const announcements = db.announcements.filter((a) => a.targetRole === "all" || a.targetRole === "participant");
    res.json({ registrations, results, announcements });
  });

  // ------------------------------------------------------- Organizer Dashboard
  app.get("/api/organizer/dashboard", requireRoles("organizer", "admin"), (req: AuthedRequest, res) => {
    const db = loadDb();
    const myEvents = db.events
      .filter((e) => req.user!.role === "admin" || e.organizerId === req.user!.id)
      .map((ev) => ({
        ...ev,
        categoryName: db.categories.find((c) => c.id === ev.categoryId)?.name || "General",
        regCount: db.registrations.filter((r) => r.eventId === ev.id && r.status !== "cancelled").length,
      }));
    const myEventIds = new Set(myEvents.map((e) => e.id));
    const registrations = db.registrations
      .filter((r) => myEventIds.has(r.eventId))
      .map((r) => {
        const u = db.users.find((user) => user.id === r.participantId);
        const ev = db.events.find((event) => event.id === r.eventId);
        return {
          ...r,
          eventTitle: ev?.title || "Event",
          participantName: u?.fullName || "Student",
          participantEmail: u?.email || "",
          department: u?.department || "",
          checkedIn: db.attendance.some((a) => a.registrationId === r.id),
        };
      });
    res.json({ myEvents, registrations, categories: db.categories });
  });

  app.post("/api/organizer/events", requireRoles("organizer", "admin"), (req: AuthedRequest, res) => {
    const title = String(req.body?.title || "").trim();
    const eventDate = String(req.body?.eventDate || "").trim();
    if (!title || !eventDate) {
      res.status(400).json({ error: "Event title and date are required." });
      return;
    }
    const db = loadDb();
    const id = db.nextId.events++;
    const ev: EventRecord = {
      id,
      title,
      slug: `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${id}`,
      description: String(req.body?.description || "").trim(),
      categoryId: Number(req.body?.categoryId || 1),
      eventType: String(req.body?.eventType || "technical"),
      organizerId: req.user!.id,
      facultyId: null,
      venue: String(req.body?.venue || "Main Auditorium").trim(),
      eventDate,
      eventTime: String(req.body?.eventTime || "09:00"),
      maxParticipants: Math.max(1, Number(req.body?.maxParticipants || 100)),
      teamEvent: Boolean(req.body?.teamEvent),
      fees: Math.max(0, Number(req.body?.fees || 0)),
      rules: String(req.body?.rules || "").trim(),
      prizes: String(req.body?.prizes || "").trim(),
      image: EVENT_IMAGES[id % EVENT_IMAGES.length],
      status: req.user!.role === "admin" ? "active" : "pending",
      isFeatured: false,
      createdAt: new Date().toISOString(),
    };
    db.events.unshift(ev);
    saveDb(db);
    res.status(201).json({ event: ev });
  });

  app.post("/api/organizer/registrations/:id/status", requireRoles("organizer", "admin"), (req: AuthedRequest, res) => {
    const db = loadDb();
    const reg = db.registrations.find((r) => r.id === Number(req.params.id));
    if (!reg) {
      res.status(404).json({ error: "Registration not found." });
      return;
    }
    const ev = db.events.find((e) => e.id === reg.eventId);
    if (!ev || (ev.organizerId !== req.user!.id && req.user!.role !== "admin")) {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    const status = String(req.body?.status || "approved");
    if (!["approved", "rejected", "waitlist"].includes(status)) {
      res.status(400).json({ error: "Invalid status." });
      return;
    }
    reg.status = status as RegistrationRecord["status"];
    addNotification(db, reg.participantId, "Registration Updated", `Your registration for ${ev.title} is now ${status}.`, "info");
    saveDb(db);
    res.json({ registration: reg });
  });

  app.post("/api/organizer/attendance", requireRoles("organizer", "admin"), (req: AuthedRequest, res) => {
    const db = loadDb();
    const regId = Number(req.body?.registrationId);
    const reg = db.registrations.find((r) => r.id === regId);
    if (!reg) {
      res.status(404).json({ error: "Registration not found." });
      return;
    }
    const ev = db.events.find((e) => e.id === reg.eventId);
    if (!ev || (ev.organizerId !== req.user!.id && req.user!.role !== "admin")) {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    if (!db.attendance.some((a) => a.registrationId === regId)) {
      db.attendance.push({
        id: db.nextId.attendance++,
        eventId: reg.eventId,
        participantId: reg.participantId,
        registrationId: regId,
        checkInTime: new Date().toISOString(),
        markedBy: req.user!.id,
      });
      saveDb(db);
    }
    res.json({ ok: true });
  });

  app.post("/api/organizer/results", requireRoles("organizer", "judge", "admin"), (req: AuthedRequest, res) => {
    const db = loadDb();
    const regId = Number(req.body?.registrationId);
    const reg = db.registrations.find((r) => r.id === regId);
    if (!reg) {
      res.status(404).json({ error: "Registration not found." });
      return;
    }
    const rank = Math.max(1, Number(req.body?.rank || 1));
    const score = Number(req.body?.score || 0);
    const remarks = String(req.body?.remarks || "").trim();
    const result: ResultRecord = {
      id: db.nextId.results++,
      eventId: reg.eventId,
      participantId: reg.participantId,
      registrationId: regId,
      rank,
      score,
      remarks,
      addedBy: req.user!.id,
      createdAt: new Date().toISOString(),
    };
    db.results.unshift(result);
    addNotification(db, reg.participantId, "Result Published", `Rank #${rank} (${score} pts) recorded.`, "success");
    saveDb(db);
    res.status(201).json({ result });
  });

  // --------------------------------------------------------- Faculty Dashboard
  app.get("/api/faculty/dashboard", requireRoles("faculty", "admin"), (_req, res) => {
    const db = loadDb();
    const events = db.events.map((ev) => ({
      ...ev,
      organizerName: db.users.find((u) => u.id === ev.organizerId)?.fullName || "Organizer",
      categoryName: db.categories.find((c) => c.id === ev.categoryId)?.name || "General",
      assignedJudges: db.eventJudges
        .filter((ej) => ej.eventId === ev.id)
        .map((ej) => db.users.find((u) => u.id === ej.judgeId)?.fullName || "Judge"),
    }));
    const judges = db.users.filter((u) => u.role === "judge" && u.isApproved).map(sanitizeUser);
    res.json({ events, judges, announcements: db.announcements });
  });

  app.post("/api/faculty/events/:id/review", requireRoles("faculty", "admin"), (req: AuthedRequest, res) => {
    const db = loadDb();
    const ev = db.events.find((e) => e.id === Number(req.params.id));
    if (!ev) {
      res.status(404).json({ error: "Event not found." });
      return;
    }
    const status = String(req.body?.status || "active");
    if (!["active", "cancelled", "completed"].includes(status)) {
      res.status(400).json({ error: "Invalid status." });
      return;
    }
    ev.status = status as EventRecord["status"];
    ev.facultyId = req.user!.id;
    addNotification(db, ev.organizerId, "Event Review Update", `'${ev.title}' is now ${status}.`, status === "active" ? "success" : "warning");
    saveDb(db);
    res.json({ event: ev });
  });

  app.post("/api/faculty/events/:id/assign-judge", requireRoles("faculty", "admin"), (req, res) => {
    const db = loadDb();
    const eventId = Number(req.params.id);
    const judgeId = Number(req.body?.judgeId);
    if (!db.eventJudges.some((ej) => ej.eventId === eventId && ej.judgeId === judgeId)) {
      db.eventJudges.push({
        id: db.nextId.eventJudges++,
        eventId,
        judgeId,
        assignedAt: new Date().toISOString(),
      });
      const ev = db.events.find((e) => e.id === eventId);
      addNotification(db, judgeId, "Judge Assignment", `Assigned to evaluate ${ev?.title || "event"}.`, "info");
      saveDb(db);
    }
    res.json({ ok: true });
  });

  app.post("/api/faculty/announcements", requireRoles("faculty", "admin"), (req: AuthedRequest, res) => {
    const title = String(req.body?.title || "").trim();
    const message = String(req.body?.message || "").trim();
    const targetRole = String(req.body?.targetRole || "all") as AnnouncementRecord["targetRole"];
    if (!title || !message) {
      res.status(400).json({ error: "Title and message are required." });
      return;
    }
    const db = loadDb();
    const announcement: AnnouncementRecord = {
      id: db.nextId.announcements++,
      title,
      message,
      postedBy: req.user!.id,
      targetRole,
      createdAt: new Date().toISOString(),
    };
    db.announcements.unshift(announcement);
    saveDb(db);
    res.status(201).json({ announcement });
  });

  // ----------------------------------------------------------- Judge Dashboard
  app.get("/api/judge/dashboard", requireRoles("judge", "admin"), (req: AuthedRequest, res) => {
    const db = loadDb();
    const assignedEventIds = new Set(
      db.eventJudges.filter((ej) => req.user!.role === "admin" || ej.judgeId === req.user!.id).map((ej) => ej.eventId),
    );
    const entries = db.registrations
      .filter((r) => assignedEventIds.has(r.eventId) && r.status === "approved")
      .map((r) => ({
        ...r,
        eventTitle: db.events.find((e) => e.id === r.eventId)?.title || "Event",
        participantName: db.users.find((u) => u.id === r.participantId)?.fullName || "Participant",
      }));
    const results = db.results.filter((resItem) => assignedEventIds.has(resItem.eventId));
    res.json({ entries, results });
  });

  // ----------------------------------------------------------- Admin Dashboard
  app.get("/api/admin/dashboard", requireRoles("admin"), (_req, res) => {
    const db = loadDb();
    res.json({
      users: db.users.map(sanitizeUser),
      events: db.events.map((ev) => ({
        ...ev,
        categoryName: db.categories.find((c) => c.id === ev.categoryId)?.name || "General",
        regCount: db.registrations.filter((r) => r.eventId === ev.id && r.status !== "cancelled").length,
      })),
      categories: db.categories,
      stats: {
        users: db.users.length,
        pendingApprovals: db.users.filter((u) => !u.isApproved).length,
        events: db.events.length,
        registrations: db.registrations.filter((r) => r.status !== "cancelled").length,
      },
    });
  });

  app.post("/api/admin/users/:id/approve", requireRoles("admin"), (req, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === Number(req.params.id));
    if (!user) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    user.isApproved = true;
    addNotification(db, user.id, "Account Approved", "Your account is now active.", "success");
    saveDb(db);
    res.json({ user: sanitizeUser(user) });
  });

  app.post("/api/admin/users/:id/toggle", requireRoles("admin"), (req: AuthedRequest, res) => {
    const db = loadDb();
    const id = Number(req.params.id);
    if (id === req.user!.id) {
      res.status(400).json({ error: "Cannot deactivate your own admin account." });
      return;
    }
    const user = db.users.find((u) => u.id === id);
    if (!user) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    user.isActive = !user.isActive;
    saveDb(db);
    res.json({ user: sanitizeUser(user) });
  });

  app.post("/api/admin/events/:id/feature", requireRoles("admin"), (req, res) => {
    const db = loadDb();
    const ev = db.events.find((e) => e.id === Number(req.params.id));
    if (!ev) {
      res.status(404).json({ error: "Event not found." });
      return;
    }
    ev.isFeatured = !ev.isFeatured;
    saveDb(db);
    res.json({ event: ev });
  });

  app.post("/api/admin/categories", requireRoles("admin"), (req, res) => {
    const name = String(req.body?.name || "").trim();
    if (!name) {
      res.status(400).json({ error: "Category name is required." });
      return;
    }
    const db = loadDb();
    const category: CategoryRecord = {
      id: db.nextId.categories++,
      name,
      icon: String(req.body?.icon || "calendar"),
      color: String(req.body?.color || "#6366f1"),
      description: String(req.body?.description || "").trim(),
    };
    db.categories.push(category);
    saveDb(db);
    res.status(201).json({ category });
  });

  // --------------------------------------------------------------- Vite / Dist
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CESAMP server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
