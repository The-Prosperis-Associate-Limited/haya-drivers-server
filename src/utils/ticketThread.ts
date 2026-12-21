import type { $Enums } from "../generated/prisma/client";

export const TICKET_GROUPS: Record<"open" | "resolved", $Enums.TicketStatus[]> = {
  open: ["OPEN", "IN_PROGRESS"],
  resolved: ["RESOLVED", "CLOSED"],
};

interface LastComment {
  message: string;
  createdAt: Date;
  author: { first_name: string | null; role: string };
}

export const lastMessageOf = (status: $Enums.TicketStatus, comments: LastComment[]) => {
  const last = comments[0];
  const fromSupport = last?.author.role === "ADMIN";

  return {
    last_message: last ? { message: last.message, createdAt: last.createdAt, from_support: fromSupport, author_first_name: last.author.first_name } : null,
    awaiting_you: fromSupport && TICKET_GROUPS.open.includes(status),
  };
};
