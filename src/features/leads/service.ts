import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerSupabase } from "@/server/supabase/server";
import type { Database } from "@/types/database.types";
import { LEAD_STATUSES, type LeadStatus } from "./constants";
import type { AdFormStore } from "./ad-form-service";
import type { InboxStore } from "./inbox-service";
import { mapLeadError, type LeadStore } from "./lead-service";

/**
 * A lead's state is changed here (S7-T07): as the signed-in user through their cookies, so the service role is not
 * used and the database's own policies decide what is allowed. The only caller is an action built with
 * `defineAction`, which has already checked the role and counted the rate limit.
 */
export async function createLeadStore(): Promise<LeadStore> {
  return leadStore(await createServerSupabase());
}

const isStatus = (value: string): value is LeadStatus =>
  (LEAD_STATUSES as readonly string[]).includes(value);

/**
 * The Lead inbox's calls (ADR-229), as the signed-in admin through their cookies: the admin functions check the caller
 * is the super admin and keep every rule; the service role is not used.
 */
export async function createInboxStore(): Promise<InboxStore> {
  return inboxStore(await createServerSupabase());
}

/** The same inbox store for any client that acts as the user (the integration tests sign in and pass theirs). */
export function inboxStore(supabase: SupabaseClient<Database>): InboxStore {
  return {
    async save(input) {
      const { data, error } = await supabase.rpc("admin_save_inbox_lead", {
        p_kind: input.kind,
        ...(input.id ? { p_id: input.id } : {}),
        ...(input.projectId ? { p_project_id: input.projectId } : {}),
        ...(input.visitDate ? { p_visit_date: input.visitDate } : {}),
        p_name: input.name,
        p_phone: input.phone,
        ...(input.email ? { p_email: input.email } : {}),
        ...(input.message ? { p_message: input.message } : {}),
        p_source: input.source,
        ...(input.campaign ? { p_campaign: input.campaign } : {}),
      });
      return { id: data ?? null, error };
    },
    async send(id) {
      const { data, error } = await supabase.rpc("admin_send_inbox_lead", { p_id: id });
      return { leadId: data ?? null, error };
    },
    async discard(input) {
      const { error } = await supabase.rpc("admin_discard_inbox_lead", {
        p_id: input.id,
        p_reason: input.reason,
      });
      return { error };
    },
    async duplicates(input) {
      const { data, error } = await supabase.rpc("admin_inbox_duplicates", {
        p_project_id: input.projectId,
        p_phone: input.phone,
        ...(input.excludeId ? { p_exclude: input.excludeId } : {}),
      });
      const row = data?.[0];
      return { lastLeadAt: row?.last_lead_at ?? null, waiting: row?.waiting ?? 0, error };
    },
  };
}

/** The same store for any client that acts as the user (the integration tests sign in and pass theirs). */
export function leadStore(supabase: SupabaseClient<Database>): LeadStore {
  return {
    async setStatus(leadId, status) {
      const { data, error } = await supabase
        .from("project_leads")
        .update({ status })
        .eq("id", leadId)
        .select("id, project_id, status")
        .maybeSingle();
      if (error) throw mapLeadError(error);
      if (!data) return null;
      if (!isStatus(data.status)) throw mapLeadError({});
      return { leadId: data.id, projectId: data.project_id, status: data.status };
    },
  };
}

/**
 * The ad form links (ADR-229 part B), written as the signed-in admin through their cookies: the table's policies let
 * only the super admin change them, and a trigger audits each change. The service role is not used.
 */
export async function createAdFormStore(): Promise<AdFormStore> {
  return adFormStore(await createServerSupabase());
}

/** The same store for any client that acts as the user. */
export function adFormStore(supabase: SupabaseClient<Database>): AdFormStore {
  const columns = (input: Parameters<AdFormStore["insert"]>[0]) => ({
    platform: input.platform,
    form_id: input.formId,
    project_id: input.projectId,
    label: input.label ?? null,
    active: input.active,
  });
  return {
    async insert(input) {
      const { data, error } = await supabase
        .from("ad_lead_forms")
        .insert(columns(input))
        .select("id")
        .maybeSingle();
      return { id: data?.id ?? null, error };
    },
    async update(id, input) {
      const { data, error } = await supabase
        .from("ad_lead_forms")
        .update(columns(input))
        .eq("id", id)
        .select("id")
        .maybeSingle();
      return { id: data?.id ?? null, error };
    },
    async remove(id) {
      const { data, error } = await supabase
        .from("ad_lead_forms")
        .delete()
        .eq("id", id)
        .select("id")
        .maybeSingle();
      return { id: data?.id ?? null, error };
    },
  };
}
