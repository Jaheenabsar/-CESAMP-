-- ============================================================
-- COLLEGE EVENT MANAGEMENT SYSTEM - DATABASE
-- Database Name: campus_db
-- ============================================================

SET FOREIGN_KEY_CHECKS = 0;
SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS campus_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE campus_db;

-- USERS TABLE
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role ENUM('admin','faculty','organizer','participant','judge') NOT NULL DEFAULT 'participant',
    department VARCHAR(100),
    phone VARCHAR(20),
    profile_pic VARCHAR(255) DEFAULT 'default.png',
    is_approved TINYINT(1) DEFAULT 0,
    is_active TINYINT(1) DEFAULT 1,
    email_verified TINYINT(1) DEFAULT 0,
    verification_token VARCHAR(191),
    reset_token VARCHAR(191),
    reset_expires DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- EVENT CATEGORIES
CREATE TABLE IF NOT EXISTS event_categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    icon VARCHAR(50),
    color VARCHAR(20),
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- EVENTS TABLE
CREATE TABLE IF NOT EXISTS events (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(191) NOT NULL,
    slug VARCHAR(191) UNIQUE,
    description TEXT,
    category_id INT,
    event_type ENUM('technical','cultural','sports','workshop','seminar','hackathon','other') DEFAULT 'technical',
    organizer_id INT,
    faculty_id INT,
    venue VARCHAR(191),
    event_date DATE NOT NULL,
    event_time TIME,
    end_date DATE,
    end_time TIME,
    registration_deadline DATETIME,
    max_participants INT DEFAULT 100,
    team_event TINYINT(1) DEFAULT 0,
    min_team_size INT DEFAULT 1,
    max_team_size INT DEFAULT 1,
    fees DECIMAL(10,2) DEFAULT 0.00,
    poster VARCHAR(191),
    rules TEXT,
    prizes TEXT,
    status ENUM('draft','pending','approved','active','completed','cancelled') DEFAULT 'pending',
    is_featured TINYINT(1) DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id) REFERENCES event_categories(id) ON DELETE SET NULL,
    FOREIGN KEY (organizer_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (faculty_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- EVENT JUDGES
CREATE TABLE IF NOT EXISTS event_judges (
    id INT AUTO_INCREMENT PRIMARY KEY,
    event_id INT NOT NULL,
    judge_id INT NOT NULL,
    assigned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY (judge_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- REGISTRATIONS
CREATE TABLE IF NOT EXISTS registrations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    event_id INT NOT NULL,
    participant_id INT NOT NULL,
    team_name VARCHAR(150),
    team_leader_id INT,
    reg_number VARCHAR(100) UNIQUE,
    qr_code VARCHAR(191),
    status ENUM('pending','approved','rejected','waitlist','cancelled') DEFAULT 'pending',
    payment_status ENUM('free','paid','pending','refunded') DEFAULT 'free',
    payment_amount DECIMAL(10,2) DEFAULT 0.00,
    payment_ref VARCHAR(100),
    seat_number VARCHAR(20),
    entry_pass_generated TINYINT(1) DEFAULT 0,
    registered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY (participant_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- TEAM MEMBERS
CREATE TABLE IF NOT EXISTS team_members (
    id INT AUTO_INCREMENT PRIMARY KEY,
    registration_id INT NOT NULL,
    participant_id INT NOT NULL,
    role VARCHAR(50) DEFAULT 'member',
    FOREIGN KEY (registration_id) REFERENCES registrations(id) ON DELETE CASCADE,
    FOREIGN KEY (participant_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ATTENDANCE
CREATE TABLE IF NOT EXISTS attendance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    event_id INT NOT NULL,
    participant_id INT NOT NULL,
    registration_id INT,
    check_in_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    check_out_time DATETIME,
    is_late TINYINT(1) DEFAULT 0,
    marked_by INT,
    method ENUM('qr','manual') DEFAULT 'manual',
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY (participant_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- RESULTS (rank is a reserved word, use backticks)
CREATE TABLE IF NOT EXISTS results (
    id INT AUTO_INCREMENT PRIMARY KEY,
    event_id INT NOT NULL,
    participant_id INT NOT NULL,
    registration_id INT,
    `rank` INT,
    score DECIMAL(8,2),
    remarks TEXT,
    certificate_generated TINYINT(1) DEFAULT 0,
    certificate_path VARCHAR(191),
    added_by INT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY (participant_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ANNOUNCEMENTS
CREATE TABLE IF NOT EXISTS announcements (
    id INT AUTO_INCREMENT PRIMARY KEY,
    event_id INT,
    title VARCHAR(191) NOT NULL,
    message TEXT NOT NULL,
    posted_by INT,
    target_role ENUM('all','participant','organizer','faculty') DEFAULT 'all',
    is_active TINYINT(1) DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY (posted_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- NOTIFICATIONS
CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(191),
    message TEXT NOT NULL,
    type ENUM('info','success','warning','error') DEFAULT 'info',
    is_read TINYINT(1) DEFAULT 0,
    link VARCHAR(191),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- PAYMENTS
CREATE TABLE IF NOT EXISTS payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    registration_id INT NOT NULL,
    participant_id INT NOT NULL,
    event_id INT NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    payment_method ENUM('cash','online','upi','card') DEFAULT 'cash',
    transaction_id VARCHAR(100),
    status ENUM('pending','completed','failed','refunded') DEFAULT 'pending',
    paid_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (registration_id) REFERENCES registrations(id) ON DELETE CASCADE,
    FOREIGN KEY (participant_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- FEEDBACK
CREATE TABLE IF NOT EXISTS feedback (
    id INT AUTO_INCREMENT PRIMARY KEY,
    event_id INT NOT NULL,
    participant_id INT NOT NULL,
    rating INT,
    comments TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY (participant_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- VOLUNTEERS
CREATE TABLE IF NOT EXISTS volunteers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    event_id INT NOT NULL,
    participant_id INT NOT NULL,
    task VARCHAR(191),
    status ENUM('pending','approved','rejected') DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY (participant_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- SEED DATA
-- ============================================================

INSERT INTO event_categories (name, icon, color, description) VALUES
('Technical', 'fa-laptop-code', '#4cc9f0', 'Coding, hackathons, tech competitions'),
('Cultural', 'fa-music', '#f72585', 'Dance, drama, music, art events'),
('Sports', 'fa-running', '#06d6a0', 'Athletic and sports competitions'),
('Workshop', 'fa-tools', '#ffd166', 'Skill-building workshops'),
('Seminar', 'fa-chalkboard-teacher', '#a8dadc', 'Educational seminars and talks'),
('Hackathon', 'fa-code', '#c77dff', 'Coding marathons and innovation challenges');

-- Demo Users (password: password)
INSERT INTO users (full_name, email, password, role, department, is_approved, email_verified) VALUES
('Super Admin', 'admin@college.edu', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'admin', 'Administration', 1, 1),
('Dr. Ramesh Kumar', 'faculty@college.edu', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'faculty', 'Computer Science', 1, 1),
('Arjun Sharma', 'organizer@college.edu', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'organizer', 'Computer Science', 1, 1),
('Priya Patel', 'participant@college.edu', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'participant', 'Electronics', 1, 1);

-- Sample Events
INSERT INTO events (title, slug, description, category_id, event_type, organizer_id, faculty_id, venue, event_date, event_time, registration_deadline, max_participants, fees, status, is_featured) VALUES
('National Hackathon 2026', 'national-hackathon-2026', 'A 24-hour coding marathon to solve real-world problems', 6, 'hackathon', 3, 2, 'Main Auditorium', '2026-04-15', '09:00:00', '2026-04-10 23:59:59', 200, 0.00, 'active', 1),
('Cultural Fiesta 2026', 'cultural-fiesta-2026', 'Annual cultural extravaganza with dance, music and drama', 2, 'cultural', 3, 2, 'Open Air Theatre', '2026-04-20', '18:00:00', '2026-04-18 23:59:59', 500, 50.00, 'active', 1),
('TechTalk Seminar', 'techtalk-seminar', 'Industry experts share insights on emerging technologies', 5, 'seminar', 3, 2, 'Seminar Hall A', '2026-04-25', '10:00:00', '2026-04-23 23:59:59', 150, 0.00, 'active', 0);

SET FOREIGN_KEY_CHECKS = 1;
