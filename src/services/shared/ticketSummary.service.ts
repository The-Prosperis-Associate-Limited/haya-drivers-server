import { TicketRepository } from "../../repositories/platform/ticket.repository";
import { TICKET_GROUPS, lastMessageOf } from "../../utils/ticketThread";

export class TicketSummaryService {
  private ticketRepo = new TicketRepository();

  async forUser(userId: string) {
    const rows = await this.ticketRepo.findSummaryRows(userId);

    const open = rows.filter((row) => TICKET_GROUPS.open.includes(row.status));
    const resolved = rows.filter((row) => TICKET_GROUPS.resolved.includes(row.status));
    const earliest = (dates: Date[]) => (dates.length ? new Date(Math.min(...dates.map((date) => date.getTime()))) : null);
    const latest = (dates: Date[]) => (dates.length ? new Date(Math.max(...dates.map((date) => date.getTime()))) : null);

    return {
      open: open.length,
      awaiting_you: open.filter((row) => lastMessageOf(row.status, row.comments).awaiting_you).length,
      resolved: resolved.length,
      oldest_open_at: earliest(open.map((row) => row.createdAt)),
      last_resolved_at: latest(resolved.map((row) => row.resolved_at).filter((date): date is Date => !!date)),
    };
  }
}
