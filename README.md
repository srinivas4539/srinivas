# ⚡ ATC Portal: Effort → Legacy
### Official Gamified Engagement Platform for ALIET Techpreneur Club

![Build Status](https://img.shields.io/badge/Build-Success-emerald?style=for-the-badge&logo=vite)
![Tech Stack](https://img.shields.io/badge/Tech-Firebase_|_React_|_Tailwind-blue?style=for-the-badge&logo=firebase)
![Project Type](https://img.shields.io/badge/Scale-Campus--Wide-blueviolet?style=for-the-badge)

---

## 📖 Project Overview
The **ATC Portal** is a high-craft digital ecosystem designed for the **Andhra Loyola Institute of Engineering and Technology (Autonomous), Vijayawada**. It quantifies student engagement into a structured, merit-based system, replacing informal tracking with a data-driven meritocracy.

## 🚀 8.1 Problem Understanding
*   **The Challenge**: Student contributions—from organizing workshops to technical mentoring—at ALIET were previously informally tracked or entirely unrecorded. This led to visibility gaps and reduced motivation.
*   **Target Users**:
    *   **Students**: Seeking verifiable recognition for their extracurricular labor.
    *   **Club Admins**: Requiring objective, data-backed insights for recruitment and awards.
*   **Relevance**: Transitioning from a "popularity-based" selection model to a **meritocratic data-driven model**.

## 🛠️ 8.2 Solution Overview
A centralized web-based platform that utilizes **Gamification Mechanics** to drive engagement.
*   **Structured XP (Experience Points)** tracking.
*   **Rotating QR Security** for attendance validation.
*   **"Invisible Labor" Claims**: Manual submission flow for unique contributions.
*   **Live Leaderboards**: Cross-departmental competition (CSE, ECE, EEE, etc.).

## 🏗️ 8.3 System Design
The system utilizes a secure Cloud-Native architecture ensuring real-time synchronization and high availability.

### Architecture Workflow
```mermaid
graph TD
    A[Student Login] --> B{Action}
    B -->|Attendance| C[Dynamic QR Scan]
    B -->|Contribution| D[Claim Form Submission]
    C --> E[Geofence/TTL Validation]
    D --> F[Admin Review Queue]
    E --> G[Update Firestore]
    F -->|Approved| G
    G --> H[Live Leaderboard Update]
    H --> I[Tier Progression]
```

## ⚖️ 8.4 Points & Gamification Strategy
We implement a rigorous point allocation system to maintain platform integrity.

### Point Allocation
| Category | Value | Description |
| :--- | :--- | :--- |
| **Event Participation** | **50 XP** | Standard workshop or seminar attendance. |
| **Domain Contribution** | **100 XP** | Active coding, designing, or coordination. |
| **Micro-Engagement** | **10 XP** | Quality Q&A participation or feedback. |

### 🏆 8.5 Tier Hierarchy
Students progress through tiers based on cumulative XP:
*   🥉 **Bronze (Beginner)**: `0 - 499 XP`
*   🥈 **Silver (Elite)**: `500 - 1,999 XP`
*   🥇 **Gold (Pro)**: `2,000+ XP` (Required for Core Team eligibility)
*   🔥 **Consistency**: "Streaks" awarded for attending 3 consecutive events.

## 💻 8.6 Technical Implementation
*   **Frontend**: React.js with **Tailwind CSS** (Cyber-Poly Design System).
*   **Backend**: **Firebase Cloud Functions** (Node.js) for secure calculations.
*   **Database**: **Google Firestore** with atomic increment/decrement for XP.
*   **Security**: Domain-level authorization and Role-Based Access Control (RBAC).

## 🧪 8.7 Prototype Demonstration
1.  **Authorize**: Secure entry via internal email/roll number.
2.  **Verify**: Dynamic QR projected at ALIET venues allows 1-tap participation logs.
3.  **Reflect**: Instant rank updates on the departmental leaderboard.

## 📈 8.8 Impact & Future Scope
### Current Impact
*   **Skill Portfolio**: Verifiable record for placements and resumes.
*   **Scalability**: Built to scale from ATC (50 members) to the entire 3,000+ ALIET student body.

### Future Scope (8.10)
*   📜 **Auto-Certificates**: Cryptographically signed PDF generation for Gold Tier members.
*   🤖 **AI Integration**: Predictive role suggestions based on historical "Domain Affiliation" data.
*   📱 **Mobile App**: Dedicated Flutter-based native experience for field-scanning.

---
**Developed for ALIET Techpreneur Club**
