import { MetaLeadReadError, type MetaLead, type MetaLeadReader } from "./types";

/** A reader for tests: answers the leads it was given and `not_found` for any other id. Records every id asked for. */
export function createFakeMetaLeadReader(
  leads: readonly MetaLead[] = [],
  options: { failWith?: MetaLeadReadError } = {},
): MetaLeadReader & { asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    async read(leadId) {
      asked.push(leadId);
      if (options.failWith) throw options.failWith;
      const lead = leads.find((item) => item.id === leadId);
      if (!lead) throw new MetaLeadReadError("not_found", "fake has no such lead");
      return lead;
    },
  };
}
