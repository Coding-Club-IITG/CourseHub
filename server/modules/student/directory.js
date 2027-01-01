import { academicTerm, currentSemester } from "../../config/academic.js";
import { registrationSyncEnabled } from "../../services/registration-portal.js";
import { Edition } from "../course/registrations.js";
import { emailCollation } from "../br/registry.js";
import User from "../user/user.model.js";
import BR from "../br/br.model.js";
import AppError from "../../utils/app-error.js";
import { escapeRegex } from "../../utils/course.js";

const pageSize = 50;

async function flagMissingBRs(rows, period) {
  const brs = rows.filter((row) => row.isBR && row.rollNumber !== "PENDING");
  if (!brs.length) return;
  const fields = { "portal.full": 1 };
  for (const { rollNumber } of brs) {
    fields["portal.missing.r" + rollNumber] = 1;
    fields["students.r" + rollNumber] = 1;
  }
  const edition = await Edition.findById(
    period.session + "/" + period.currentYear,
  )
    .select(fields)
    .lean();
  if (!edition?.portal) return;
  for (const row of brs) {
    const key = "r" + row.rollNumber;
    if (
      edition.portal.missing?.[key] ||
      (edition.portal.full && !edition.students?.[key])
    )
      row.missingRegistration = true;
  }
}

// Include invited BRs who haven't signed in yet
const representatives = [
  {
    $lookup: {
      from: User.collection.name,
      localField: "email",
      foreignField: "email",
      pipeline: [
        {
          $project: {
            name: 1,
            rollNumber: 1,
            degree: 1,
            department: 1,
          },
        },
        { $limit: 1 },
      ],
      as: "student",
    },
  },
  { $unwind: { path: "$student", preserveNullAndEmptyArrays: true } },
  {
    $project: {
      _id: { $ifNull: ["$student._id", "$_id"] },
      name: { $ifNull: ["$student.name", "Pending Registration"] },
      rollNumber: { $ifNull: ["$student.rollNumber", "PENDING"] },
      email: 1,
      degree: "$student.degree",
      department: "$student.department",
      isBR: { $literal: true },
    },
  },
];

export async function directoryPage(query, brOnly) {
  const { q = "", page = "1" } = query;
  if (
    typeof q !== "string" ||
    q.length > 128 ||
    q.includes("\0") ||
    typeof page !== "string" ||
    !/^[1-9]\d{0,7}$/.test(page)
  ) {
    throw new AppError(400, "Invalid directory search");
  }
  const stages = brOnly ? [...representatives] : [];
  const term = q.trim();
  if (term) {
    const regex = new RegExp(escapeRegex(term), "i");
    const fields = [{ name: regex }];
    if (brOnly) fields.push({ email: regex }, { rollNumber: regex });
    if (/^\d+$/.test(term)) {
      fields.push({
        $expr: { $regexMatch: { input: { $toString: "$rollNumber" }, regex } },
      });
    }
    stages.push({ $match: { $or: fields } });
  }

  stages.push(
    { $sort: brOnly ? { email: 1, _id: 1 } : { rollNumber: -1 } },
    {
      $project: {
        name: 1,
        rollNumber: 1,
        email: 1,
        degree: 1,
        department: 1,
        isBR: 1,
      },
    },
    {
      $facet: {
        rows: [
          { $skip: (Number(page) - 1) * pageSize },
          { $limit: pageSize },
          ...(brOnly
            ? []
            : [
                {
                  $lookup: {
                    from: BR.collection.name,
                    localField: "email",
                    foreignField: "email",
                    as: "roles",
                  },
                },
                { $set: { isBR: { $gt: [{ $size: "$roles" }, 0] } } },
                { $unset: "roles" },
              ]),
        ],
        count: [{ $count: "total" }],
      },
    },
  );
  const search = (brOnly ? BR : User).aggregate(stages);
  search.collation(emailCollation);
  const [{ rows, count }] = await search;
  const period = academicTerm();
  for (const row of rows) {
    if (row.rollNumber) row.semester = currentSemester(row.rollNumber, period);
  }
  const registrationSync = registrationSyncEnabled();
  if (registrationSync) await flagMissingBRs(rows, period);
  return { rows, total: count[0]?.total ?? 0, pageSize, registrationSync };
}
