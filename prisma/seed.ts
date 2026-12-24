import {
  PrismaClient,
  UserRole,
  SchemeStatus,
  MilestoneStatus,
  PriorityLevel,
  ActivityStatus,
  ApprovalType,
  ApprovalStatus,
  ProcurementType,
  ProcurementMethod,
  ProcurementStatus,
} from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";

const prisma = new PrismaClient();

function createFixturePasswordHash() {
  return bcrypt.hash(randomBytes(32).toString("base64url"), 10);
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Sample schemes and users are for development only.");
  }

  const adminUser = await prisma.user.upsert({
    where: { email: "admin@epd.gov.pk" },
    update: {},
    create: {
      name: "System Administrator",
      email: "admin@epd.gov.pk",
      passwordHash: await createFixturePasswordHash(),
      role: UserRole.ADMIN,
      wing: "IT & MIS Wing",
      designation: "Deputy Director (IT)",
      isActive: true,
    },
  });

  await prisma.user.upsert({
    where: { email: "dg@epd.gov.pk" },
    update: {},
    create: {
      name: "Director General (EPA)",
      email: "dg@epd.gov.pk",
      passwordHash: await createFixturePasswordHash(),
      role: UserRole.EXECUTIVE,
      wing: "Directorate General",
      designation: "Director General",
      isActive: true,
    },
  });

  await prisma.user.upsert({
    where: { email: "pd@epd.gov.pk" },
    update: {},
    create: {
      name: "Project Director (Development)",
      email: "pd@epd.gov.pk",
      passwordHash: await createFixturePasswordHash(),
      role: UserRole.PROGRAM_MANAGER,
      wing: "Planning & Development Wing",
      designation: "Project Director",
      isActive: true,
    },
  });

  await prisma.user.upsert({
    where: { email: "me.officer@epd.gov.pk" },
    update: {},
    create: {
      name: "M&E Officer",
      email: "me.officer@epd.gov.pk",
      passwordHash: await createFixturePasswordHash(),
      role: UserRole.DATA_ENTRY,
      wing: "Monitoring & Evaluation Cell",
      designation: "Assistant Director (M&E)",
      isActive: true,
    },
  });

  const existingSchemes = await prisma.scheme.count();
  if (existingSchemes > 0) {
    console.log("Schemes already seeded; skipping duplicate scheme creation.");
    return;
  }

  // 1. WQMS
  await prisma.scheme.create({
    data: {
      code: "ADP-ENV-001",
      title: "Water Quality Monitoring System (WQMS)",
      category: "Water Quality & Monitoring",
      wing: "Environmental Monitoring Wing",
      district: "Provincial / Multi-District",
      focalPerson: "Engr. Tariq Mahmood",
      focalContact: "+92-300-0000001",
      approvedCost: 485.5,
      startDate: new Date("2024-07-01"),
      targetEndDate: new Date("2026-06-30"),
      status: SchemeStatus.ONGOING,
      description:
        "Deployment of automated real-time river and groundwater quality monitoring stations integrated with central EPA dashboard.",
      financialEntries: {
        create: [
          {
            fiscalYear: "FY 2024-25",
            periodLabel: "Annual Total",
            allocationAmount: 180.0,
            releasedAmount: 165.0,
            expenditureAmount: 148.25,
            liabilityAmount: 12.0,
            remarks: "Phase-I sensor procurement and civil works completed.",
            createdById: adminUser.id,
          },
          {
            fiscalYear: "FY 2025-26",
            periodLabel: "Q1-Q2",
            allocationAmount: 220.0,
            releasedAmount: 110.0,
            expenditureAmount: 72.4,
            liabilityAmount: 18.5,
            remarks: "Q2 tranche released for station telemetry integration.",
            createdById: adminUser.id,
          },
        ],
      },
      milestones: {
        create: [
          {
            title: "Site Survey & Telemetry Design",
            weightPct: 20,
            targetPct: 100,
            achievedPct: 100,
            status: MilestoneStatus.COMPLETED,
            dueDate: new Date("2025-01-15"),
            completedDate: new Date("2025-01-10"),
          },
          {
            title: "Procurement & Installation of 15 Monitoring Stations",
            weightPct: 50,
            targetPct: 80,
            achievedPct: 60,
            status: MilestoneStatus.IN_PROGRESS,
            dueDate: new Date("2026-03-31"),
          },
          {
            title: "Central Command Dashboard & Calibration",
            weightPct: 30,
            targetPct: 50,
            achievedPct: 30,
            status: MilestoneStatus.IN_PROGRESS,
            dueDate: new Date("2026-06-15"),
          },
        ],
      },
      pendingActivities: {
        create: [
          {
            title: "NOC for riverside civil foundation at 3 sites",
            assignedTo: "Deputy Director (Field)",
            wing: "Environmental Monitoring Wing",
            priority: PriorityLevel.HIGH,
            dueDate: new Date("2026-12-30"),
            status: ActivityStatus.IN_PROGRESS,
            blockerReason: "Awaiting Irrigation Department site clearance.",
          },
        ],
      },
      approvals: {
        create: [
          {
            approvalType: ApprovalType.PDWP,
            title: "PC-I Approval by PDWP",
            forumName: "PDWP",
            referenceNo: "PDWP/ENV/2024/118",
            submittedDate: new Date("2024-05-02"),
            approvedDate: new Date("2024-06-14"),
            status: ApprovalStatus.APPROVED,
          },
          {
            approvalType: ApprovalType.ADMINISTRATIVE_APPROVAL,
            title: "Administrative Approval (AA)",
            forumName: "Environment Department",
            referenceNo: "SO(DEV)/AA-44/2024",
            submittedDate: new Date("2024-06-20"),
            approvedDate: new Date("2024-06-28"),
            status: ApprovalStatus.APPROVED,
          },
        ],
      },
      procurements: {
        create: [
          {
            packageName: "Supply & Installation of Automated WQMS Probes",
            procurementType: ProcurementType.GOODS,
            method: ProcurementMethod.EPADS,
            estimatedCost: 310.0,
            contractAmount: 294.5,
            vendorName: "EnviroTech Systems Pvt. Ltd.",
            tenderDate: new Date("2024-09-10"),
            contractDate: new Date("2024-11-22"),
            status: ProcurementStatus.IN_DELIVERY,
          },
        ],
      },
    },
  });

  // 2. Anti-Smog Guns Deployment
  await prisma.scheme.create({
    data: {
      code: "ADP-ENV-002",
      title: "Anti-Smog Guns Deployment",
      category: "Air Quality & Smog Mitigation",
      wing: "Smog Mitigation Task Force",
      district: "Lahore & High-AQI Corridors",
      focalPerson: "Ms. Ayesha Siddiqui",
      focalContact: "+92-300-0000002",
      approvedCost: 320.0,
      startDate: new Date("2025-07-01"),
      targetEndDate: new Date("2026-06-30"),
      status: SchemeStatus.DELAYED,
      description:
        "Procurement and operational deployment of truck-mounted anti-smog misting cannons across critical urban hotspots.",
      financialEntries: {
        create: [
          {
            fiscalYear: "FY 2025-26",
            periodLabel: "Q1-Q2",
            allocationAmount: 320.0,
            releasedAmount: 160.0,
            expenditureAmount: 95.0,
            liabilityAmount: 45.0,
            remarks: "50% funds released; remaining linked to second shipment.",
            createdById: adminUser.id,
          },
        ],
      },
      milestones: {
        create: [
          {
            title: "Technical Specifications & Tender Finalization",
            weightPct: 25,
            targetPct: 100,
            achievedPct: 100,
            status: MilestoneStatus.COMPLETED,
            dueDate: new Date("2025-09-15"),
            completedDate: new Date("2025-09-12"),
          },
          {
            title: "Delivery of 12 Truck-Mounted Anti-Smog Units",
            weightPct: 55,
            targetPct: 100,
            achievedPct: 50,
            status: MilestoneStatus.DELAYED,
            dueDate: new Date("2025-11-30"),
            remarks: "6 units delivered; customs clearance pending for remaining 6.",
          },
          {
            title: "Staff Training & Hotspot Roster Operations",
            weightPct: 20,
            targetPct: 75,
            achievedPct: 40,
            status: MilestoneStatus.IN_PROGRESS,
            dueDate: new Date("2026-02-28"),
          },
        ],
      },
      pendingActivities: {
        create: [
          {
            title: "Expedite customs duty exemption letter for Lot-2 units",
            assignedTo: "Director (Admin & Finance)",
            wing: "Smog Mitigation Task Force",
            priority: PriorityLevel.CRITICAL,
            dueDate: new Date("2026-12-22"),
            status: ActivityStatus.BLOCKED,
            blockerReason: "Pending endorsement from Finance Department.",
          },
        ],
      },
      approvals: {
        create: [
          {
            approvalType: ApprovalType.DDWP,
            title: "PC-I Approval by DDWP",
            forumName: "DDWP",
            referenceNo: "DDWP/SMOG/2025/09",
            submittedDate: new Date("2025-06-05"),
            approvedDate: new Date("2025-06-25"),
            status: ApprovalStatus.APPROVED,
          },
        ],
      },
      procurements: {
        create: [
          {
            packageName: "12 High-Throw Truck-Mounted Anti-Smog Guns",
            procurementType: ProcurementType.GOODS,
            method: ProcurementMethod.PPRA_OPEN,
            estimatedCost: 295.0,
            contractAmount: 288.0,
            vendorName: "CleanAir Engineering Co.",
            tenderDate: new Date("2025-08-01"),
            contractDate: new Date("2025-09-25"),
            status: ProcurementStatus.IN_DELIVERY,
          },
        ],
      },
    },
  });

  // 3. Fuel Quality Testing Laboratories
  await prisma.scheme.create({
    data: {
      code: "ADP-ENV-003",
      title: "Fuel Quality Testing Laboratories",
      category: "Laboratory Infrastructure",
      wing: "Fuel Standards & Compliance Wing",
      district: "Lahore, Multan, Rawalpindi",
      focalPerson: "Dr. Kamran Haider",
      focalContact: "+92-300-0000003",
      approvedCost: 610.0,
      startDate: new Date("2025-07-01"),
      targetEndDate: new Date("2027-06-30"),
      status: SchemeStatus.ONGOING,
      description:
        "Establishment of ISO-17025 compliant fuel testing labs for sulfur, octane, and particulate compliance testing.",
      financialEntries: {
        create: [
          {
            fiscalYear: "FY 2025-26",
            periodLabel: "Q1-Q2",
            allocationAmount: 250.0,
            releasedAmount: 125.0,
            expenditureAmount: 42.75,
            liabilityAmount: 20.0,
            remarks: "Lab civil renovation initiated at Lahore & Rawalpindi.",
            createdById: adminUser.id,
          },
        ],
      },
      milestones: {
        create: [
          {
            title: "Lab Building Rehabilitation & HVAC",
            weightPct: 35,
            targetPct: 70,
            achievedPct: 55,
            status: MilestoneStatus.IN_PROGRESS,
            dueDate: new Date("2026-04-30"),
          },
          {
            title: "Procurement of GC-MS & Sulfur Analyzers",
            weightPct: 45,
            targetPct: 40,
            achievedPct: 25,
            status: MilestoneStatus.IN_PROGRESS,
            dueDate: new Date("2026-09-30"),
          },
          {
            title: "ISO-17025 Accreditation Readiness",
            weightPct: 20,
            targetPct: 10,
            achievedPct: 0,
            status: MilestoneStatus.NOT_STARTED,
            dueDate: new Date("2027-05-30"),
          },
        ],
      },
      pendingActivities: {
        create: [
          {
            title: "Finalize technical evaluation report for GC-MS tender",
            assignedTo: "Procurement Committee",
            wing: "Fuel Standards & Compliance Wing",
            priority: PriorityLevel.HIGH,
            dueDate: new Date("2027-01-10"),
            status: ActivityStatus.OPEN,
          },
        ],
      },
      approvals: {
        create: [
          {
            approvalType: ApprovalType.PDWP,
            title: "PC-I Clearance (PDWP)",
            forumName: "PDWP",
            referenceNo: "PDWP/FUEL/2025/41",
            submittedDate: new Date("2025-05-12"),
            approvedDate: new Date("2025-06-19"),
            status: ApprovalStatus.APPROVED,
          },
          {
            approvalType: ApprovalType.TECHNICAL_SANCTION,
            title: "Technical Sanction for Civil Works (Multan Lab)",
            forumName: "C&W Department",
            submittedDate: new Date("2025-10-05"),
            status: ApprovalStatus.UNDER_REVIEW,
          },
        ],
      },
      procurements: {
        create: [
          {
            packageName: "Analytical Fuel Testing Equipment Lot-A",
            procurementType: ProcurementType.GOODS,
            method: ProcurementMethod.EPADS,
            estimatedCost: 380.0,
            tenderDate: new Date("2025-11-01"),
            status: ProcurementStatus.BID_EVALUATION,
          },
        ],
      },
    },
  });

  // 4. EPA Laboratories
  await prisma.scheme.create({
    data: {
      code: "ADP-ENV-004",
      title: "Upgradation & Strengthening of EPA Laboratories",
      category: "Laboratory Infrastructure",
      wing: "EPA Central Lab Directorate",
      district: "Regional Divisions (8 Labs)",
      focalPerson: "Dr. Naila Farooq",
      focalContact: "+92-300-0000004",
      approvedCost: 750.0,
      startDate: new Date("2024-07-01"),
      targetEndDate: new Date("2026-12-31"),
      status: SchemeStatus.ONGOING,
      description:
        "Modernization of 8 divisional EPA laboratories with stack emission, ambient air, and industrial effluent testing equipment.",
      financialEntries: {
        create: [
          {
            fiscalYear: "FY 2024-25",
            periodLabel: "Annual Total",
            allocationAmount: 300.0,
            releasedAmount: 290.0,
            expenditureAmount: 274.1,
            liabilityAmount: 10.0,
            createdById: adminUser.id,
          },
          {
            fiscalYear: "FY 2025-26",
            periodLabel: "Q1-Q2",
            allocationAmount: 350.0,
            releasedAmount: 210.0,
            expenditureAmount: 145.6,
            liabilityAmount: 22.0,
            createdById: adminUser.id,
          },
        ],
      },
      milestones: {
        create: [
          {
            title: "Civil Upgrades Across 8 Divisional Labs",
            weightPct: 30,
            targetPct: 100,
            achievedPct: 90,
            status: MilestoneStatus.IN_PROGRESS,
            dueDate: new Date("2026-03-01"),
          },
          {
            title: "Installation of Spectrophotometers & Stack Analyzers",
            weightPct: 50,
            targetPct: 80,
            achievedPct: 70,
            status: MilestoneStatus.IN_PROGRESS,
            dueDate: new Date("2026-08-30"),
          },
          {
            title: "LIMS Software Rollout & Staff Certification",
            weightPct: 20,
            targetPct: 50,
            achievedPct: 35,
            status: MilestoneStatus.IN_PROGRESS,
            dueDate: new Date("2026-11-30"),
          },
        ],
      },
      pendingActivities: {
        create: [
          {
            title: "Sign off LIMS UAT checklist for Bahawalpur & Gujranwala labs",
            assignedTo: "Senior Scientific Officer",
            wing: "EPA Central Lab Directorate",
            priority: PriorityLevel.MEDIUM,
            dueDate: new Date("2027-01-05"),
            status: ActivityStatus.OPEN,
          },
        ],
      },
      approvals: {
        create: [
          {
            approvalType: ApprovalType.REVISED_PC1,
            title: "Revised PC-I for Additional Stack Analyzers",
            forumName: "PDWP",
            referenceNo: "PDWP/EPA-LAB/2025/77",
            submittedDate: new Date("2025-11-15"),
            status: ApprovalStatus.SUBMITTED,
          },
        ],
      },
      procurements: {
        create: [
          {
            packageName: "Laboratory Information Management System (LIMS)",
            procurementType: ProcurementType.CONSULTANCY,
            method: ProcurementMethod.EPADS,
            estimatedCost: 55.0,
            contractAmount: 49.8,
            vendorName: "LabSoft Digital Solutions",
            tenderDate: new Date("2025-04-10"),
            contractDate: new Date("2025-07-18"),
            status: ProcurementStatus.AWARDED,
          },
        ],
      },
    },
  });

  // 5. Other Development Scheme (example)
  await prisma.scheme.create({
    data: {
      code: "ADP-ENV-005",
      title: "Low-Cost Ambient Air Quality Sensor Network",
      category: "Other Development Schemes",
      wing: "Air Quality Cell",
      district: "Major Industrial Estates",
      focalPerson: "Mr. Bilal Ahmed",
      focalContact: "+92-300-0000005",
      approvedCost: 145.0,
      startDate: new Date("2026-01-01"),
      targetEndDate: new Date("2027-06-30"),
      status: SchemeStatus.PLANNING,
      description:
        "Expansion of 50 IoT particulate matter (PM2.5/PM10) micro-sensors around industrial zones.",
      financialEntries: {
        create: [
          {
            fiscalYear: "FY 2025-26",
            periodLabel: "Token Allocation",
            allocationAmount: 35.0,
            releasedAmount: 0.0,
            expenditureAmount: 0.0,
            liabilityAmount: 0.0,
            remarks: "Awaiting DDWP approval for initial release.",
            createdById: adminUser.id,
          },
        ],
      },
      approvals: {
        create: [
          {
            approvalType: ApprovalType.PC1,
            title: "Initial PC-I Submission",
            forumName: "DDWP",
            submittedDate: new Date("2026-11-20"),
            status: ApprovalStatus.UNDER_REVIEW,
          },
        ],
      },
      pendingActivities: {
        create: [
          {
            title: "Respond to P&D Department observations on recurring O&M cost",
            assignedTo: "Planning Officer",
            wing: "Air Quality Cell",
            priority: PriorityLevel.HIGH,
            dueDate: new Date("2026-12-28"),
            status: ActivityStatus.OPEN,
          },
        ],
      },
    },
  });

  console.log("Seed completed: 4 department users and 5 schemes created.");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
