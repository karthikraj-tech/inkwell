import type mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { lookupAuthorNames } from "@/lib/posts";
import { CommentModel } from "@/models/comment.model";
import { ModerationLogModel } from "@/models/moderation-log.model";
import { PostModel } from "@/models/post.model";
import { ReportModel, type ReportReason, type ReportStatus, type ReportTargetType } from "@/models/report.model";

export interface ModerationReportDTO {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  postId: string;
  postSlug: string | null;
  postTitle: string | null;
  targetPreview: string;
  targetIsHidden: boolean;
  reporter: { id: string; name: string };
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  createdAt: string;
}

export interface ModerationLogDTO {
  id: string;
  actor: { id: string; name: string };
  action: string;
  targetType: string;
  targetId: string;
  reportId: string | null;
  note: string;
  createdAt: string;
}

export interface AdminModerationDashboardDTO {
  counts: {
    openReports: number;
    hiddenPosts: number;
    hiddenComments: number;
    totalLogs: number;
  };
  reports: ModerationReportDTO[];
  logs: ModerationLogDTO[];
}

/**
 * Shared read service for the Admin moderation dashboard and API.
 * Callers MUST verify ADMIN role on the server before invoking this.
 */
export async function getAdminModerationData(
  statusFilter: ReportStatus | "ALL" = "OPEN",
): Promise<AdminModerationDashboardDTO> {
  await connectToDatabase();

  const reportQuery =
    statusFilter === "ALL" ? {} : { status: statusFilter };

  const [openReports, hiddenPosts, hiddenComments, totalLogs, reportDocs, logDocs] =
    await Promise.all([
      ReportModel.countDocuments({ status: "OPEN" }),
      PostModel.countDocuments({ isHidden: true }),
      CommentModel.countDocuments({ isHidden: true, isDeleted: false }),
      ModerationLogModel.countDocuments({}),
      ReportModel.find(reportQuery)
        .sort({ createdAt: -1, _id: -1 })
        .limit(50)
        .lean(),
      ModerationLogModel.find({})
        .sort({ createdAt: -1, _id: -1 })
        .limit(50)
        .lean(),
    ]);

  const postIds = reportDocs.map((r) => r.postId);
  const commentTargetIds = reportDocs
    .filter((r) => r.targetType === "COMMENT")
    .map((r) => r.targetId);

  const [posts, comments] = await Promise.all([
    postIds.length > 0
      ? PostModel.find(
          { _id: { $in: postIds } },
          { title: 1, slug: 1, isHidden: 1 },
        ).lean()
      : Promise.resolve([]),
    commentTargetIds.length > 0
      ? CommentModel.find(
          { _id: { $in: commentTargetIds } },
          { content: 1, isHidden: 1, isDeleted: 1 },
        ).lean()
      : Promise.resolve([]),
  ]);

  const postMap = new Map(posts.map((p) => [p._id.toString(), p]));
  const commentMap = new Map(comments.map((c) => [c._id.toString(), c]));

  const userIds: mongoose.Types.ObjectId[] = [
    ...reportDocs.map((r) => r.reporterId),
    ...logDocs.map((l) => l.actorId),
  ];
  const userNames = await lookupAuthorNames(userIds);

  const reports: ModerationReportDTO[] = reportDocs.map((report) => {
    const post = postMap.get(report.postId.toString());
    const comment =
      report.targetType === "COMMENT"
        ? commentMap.get(report.targetId.toString())
        : undefined;

    const targetPreview =
      report.targetType === "POST"
        ? (post?.title ?? "(Deleted post)")
        : comment
          ? comment.isDeleted
            ? "[Comment deleted]"
            : comment.content.slice(0, 180)
          : "(Deleted comment)";

    const targetIsHidden =
      report.targetType === "POST"
        ? Boolean(post?.isHidden)
        : Boolean(comment?.isHidden);

    return {
      id: report._id.toString(),
      targetType: report.targetType,
      targetId: report.targetId.toString(),
      postId: report.postId.toString(),
      postSlug: post?.slug ?? null,
      postTitle: post?.title ?? null,
      targetPreview,
      targetIsHidden,
      reporter: {
        id: report.reporterId.toString(),
        name: userNames.get(report.reporterId.toString()) ?? "Unknown user",
      },
      reason: report.reason,
      details: report.details,
      status: report.status,
      createdAt: report.createdAt.toISOString(),
    };
  });

  const logs: ModerationLogDTO[] = logDocs.map((log) => ({
    id: log._id.toString(),
    actor: {
      id: log.actorId.toString(),
      name: userNames.get(log.actorId.toString()) ?? "Admin",
    },
    action: log.action,
    targetType: log.targetType,
    targetId: log.targetId.toString(),
    reportId: log.reportId ? log.reportId.toString() : null,
    note: log.note,
    createdAt: log.createdAt.toISOString(),
  }));

  return {
    counts: {
      openReports,
      hiddenPosts,
      hiddenComments,
      totalLogs,
    },
    reports,
    logs,
  };
}
