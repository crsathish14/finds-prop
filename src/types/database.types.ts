
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ad_lead_forms": {
                  Row: {
                    "active": boolean,"created_at": string,"form_id": string,"id": string,"label": string | null,"platform": string,"project_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"form_id": string,"id"?: string,"label"?: string | null,"platform": string,"project_id": string,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"form_id"?: string,"id"?: string,"label"?: string | null,"platform"?: string,"project_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ad_lead_forms_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_assistant_settings": {
                  Row: {
                    "credit_bought_usd": number | null,"id": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "credit_bought_usd"?: number | null,"id"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "credit_bought_usd"?: number | null,"id"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"ai_chat_leads": {
                  Row: {
                    "chat_id": string | null,"id": string,"kind": string,"occurred_at": string,"proposal_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "chat_id"?: string | null,"id"?: string,"kind": string,"occurred_at"?: string,"proposal_id": string
                  }
                  Update: {
                    "chat_id"?: string | null,"id"?: string,"kind"?: string,"occurred_at"?: string,"proposal_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ai_usage_events": {
                  Row: {
                    "agent_limit": string | null,"cached_input_tokens": number,"caller": string,"chat_id": string | null,"created_at": string,"duration_ms": number,"fallback_reason": string | null,"id": string,"input_tags": (string)[],"input_tokens": number,"limited_by": string | null,"model": string | null,"no_match": Json | null,"number_ungrounded": number,"occurred_at": string,"outcome": string,"output_counts": NonNullable<Json>,"output_tags": (string)[],"output_tokens": number,"prompt_version": string,"provider": string | null,"request_id": string,"retried": boolean,"rounds": number,"tool_calls_per_round": (number)[],"tools_ran": (string)[],"topic": string | null,"user_id": string | null,"visitor_hash": string | null,"web_searches": number
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_limit"?: string | null,"cached_input_tokens"?: number,"caller": string,"chat_id"?: string | null,"created_at"?: string,"duration_ms"?: number,"fallback_reason"?: string | null,"id"?: string,"input_tags"?: (string)[],"input_tokens"?: number,"limited_by"?: string | null,"model"?: string | null,"no_match"?: Json | null,"number_ungrounded"?: number,"occurred_at": string,"outcome": string,"output_counts"?: NonNullable<Json>,"output_tags"?: (string)[],"output_tokens"?: number,"prompt_version": string,"provider"?: string | null,"request_id": string,"retried"?: boolean,"rounds"?: number,"tool_calls_per_round"?: (number)[],"tools_ran"?: (string)[],"topic"?: string | null,"user_id"?: string | null,"visitor_hash"?: string | null,"web_searches"?: number
                  }
                  Update: {
                    "agent_limit"?: string | null,"cached_input_tokens"?: number,"caller"?: string,"chat_id"?: string | null,"created_at"?: string,"duration_ms"?: number,"fallback_reason"?: string | null,"id"?: string,"input_tags"?: (string)[],"input_tokens"?: number,"limited_by"?: string | null,"model"?: string | null,"no_match"?: Json | null,"number_ungrounded"?: number,"occurred_at"?: string,"outcome"?: string,"output_counts"?: NonNullable<Json>,"output_tags"?: (string)[],"output_tokens"?: number,"prompt_version"?: string,"provider"?: string | null,"request_id"?: string,"retried"?: boolean,"rounds"?: number,"tool_calls_per_round"?: (number)[],"tools_ran"?: (string)[],"topic"?: string | null,"user_id"?: string | null,"visitor_hash"?: string | null,"web_searches"?: number
                  }
                  Relationships: [
                    
                  ]
                },"ai_web_answers": {
                  Row: {
                    "answer": string,"expires_at": string,"id": string,"last_used_at": string,"query": string,"query_key": string,"searched_at": string,"sources": NonNullable<Json>,"times_used": number
                  }
                  ComputedFields: never
                  Insert: {
                    "answer": string,"expires_at": string,"id"?: string,"last_used_at"?: string,"query": string,"query_key": string,"searched_at"?: string,"sources"?: NonNullable<Json>,"times_used"?: number
                  }
                  Update: {
                    "answer"?: string,"expires_at"?: string,"id"?: string,"last_used_at"?: string,"query"?: string,"query_key"?: string,"searched_at"?: string,"sources"?: NonNullable<Json>,"times_used"?: number
                  }
                  Relationships: [
                    
                  ]
                },"app_config": {
                  Row: {
                    "description": string | null,"key": string,"updated_at": string,"value": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"key": string,"updated_at"?: string,"value": string
                  }
                  Update: {
                    "description"?: string | null,"key"?: string,"updated_at"?: string,"value"?: string
                  }
                  Relationships: [
                    
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"actor_role": string,"at": string,"diff": NonNullable<Json>,"entity_id": string | null,"entity_type": string,"id": number,"ip_hash": string | null,"request_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"actor_role": string,"at"?: string,"diff"?: NonNullable<Json>,"entity_id"?: string | null,"entity_type": string,"id"?: never,"ip_hash"?: string | null,"request_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"actor_role"?: string,"at"?: string,"diff"?: NonNullable<Json>,"entity_id"?: string | null,"entity_type"?: string,"id"?: never,"ip_hash"?: string | null,"request_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"blog_posts": {
                  Row: {
                    "author_name": string,"body": NonNullable<Json>,"category_id": string | null,"city_key": string | null,"cover_alt": string | null,"cover_path": string | null,"created_at": string,"deleted_at": string | null,"excerpt": string,"id": string,"property_type": string | null,"published_at": string | null,"read_minutes": number | null,"search_vector": unknown,"seo_description": string | null,"seo_title": string | null,"slug": string,"status": string,"tags": (string)[],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_name": string,"body"?: NonNullable<Json>,"category_id"?: string | null,"city_key"?: string | null,"cover_alt"?: string | null,"cover_path"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"excerpt"?: string,"id"?: string,"property_type"?: string | null,"published_at"?: string | null,"read_minutes"?: never,"search_vector"?: never,"seo_description"?: string | null,"seo_title"?: string | null,"slug": string,"status"?: string,"tags"?: (string)[],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "author_name"?: string,"body"?: NonNullable<Json>,"category_id"?: string | null,"city_key"?: string | null,"cover_alt"?: string | null,"cover_path"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"excerpt"?: string,"id"?: string,"property_type"?: string | null,"published_at"?: string | null,"read_minutes"?: never,"search_vector"?: never,"seo_description"?: string | null,"seo_title"?: string | null,"slug"?: string,"status"?: string,"tags"?: (string)[],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "blog_posts_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "content_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "blog_posts_city_key_fkey"
      columns: ["city_key"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["key"]
    }
                  ]
                },"builder_ai_blocks": {
                  Row: {
                    "blocked_at": string,"blocked_by": string | null,"builder_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_at"?: string,"blocked_by"?: string | null,"builder_id": string
                  }
                  Update: {
                    "blocked_at"?: string,"blocked_by"?: string | null,"builder_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "builder_ai_blocks_builder_id_fkey"
      columns: ["builder_id"]
isOneToOne: true
      referencedRelation: "builders"
      referencedColumns: ["id"]
    }
                  ]
                },"builder_ai_problem_reports": {
                  Row: {
                    "admin_note": string | null,"chat_id": string,"created_at": string,"expires_at": string,"filled": NonNullable<Json>,"id": string,"messages": NonNullable<Json>,"project_id": string | null,"resolved_at": string | null,"resolved_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_note"?: string | null,"chat_id": string,"created_at"?: string,"expires_at"?: string,"filled"?: NonNullable<Json>,"id"?: string,"messages": NonNullable<Json>,"project_id"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "admin_note"?: string | null,"chat_id"?: string,"created_at"?: string,"expires_at"?: string,"filled"?: NonNullable<Json>,"id"?: string,"messages"?: NonNullable<Json>,"project_id"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "builder_ai_problem_reports_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"builder_feedback": {
                  Row: {
                    "builder_id": string,"created_at": string,"id": string,"message": string,"reviewed_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "builder_id": string,"created_at"?: string,"id"?: string,"message": string,"reviewed_at"?: string | null
                  }
                  Update: {
                    "builder_id"?: string,"created_at"?: string,"id"?: string,"message"?: string,"reviewed_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "builder_feedback_builder_id_fkey"
      columns: ["builder_id"]
isOneToOne: false
      referencedRelation: "builders"
      referencedColumns: ["id"]
    }
                  ]
                },"builder_research_links": {
                  Row: {
                    "builder_id": string,"created_at": string,"position": number,"topic": string,"updated_at": string,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "builder_id": string,"created_at"?: string,"position": number,"topic": string,"updated_at"?: string,"url": string
                  }
                  Update: {
                    "builder_id"?: string,"created_at"?: string,"position"?: number,"topic"?: string,"updated_at"?: string,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "builder_research_links_builder_id_fkey"
      columns: ["builder_id"]
isOneToOne: false
      referencedRelation: "builders"
      referencedColumns: ["id"]
    }
                  ]
                },"builder_research_pages": {
                  Row: {
                    "body": string,"builder_id": string,"links": NonNullable<Json>,"page_key": string,"read_at": string,"title": string,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"builder_id": string,"links"?: NonNullable<Json>,"page_key": string,"read_at"?: string,"title"?: string,"url": string
                  }
                  Update: {
                    "body"?: string,"builder_id"?: string,"links"?: NonNullable<Json>,"page_key"?: string,"read_at"?: string,"title"?: string,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "builder_research_pages_builder_id_fkey"
      columns: ["builder_id"]
isOneToOne: false
      referencedRelation: "builders"
      referencedColumns: ["id"]
    }
                  ]
                },"builder_research_reads": {
                  Row: {
                    "builder_id": string,"created_at": string,"id": number,"kind": string,"ok": boolean,"problem": string | null,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "builder_id": string,"created_at"?: string,"id"?: never,"kind": string,"ok": boolean,"problem"?: string | null,"url": string
                  }
                  Update: {
                    "builder_id"?: string,"created_at"?: string,"id"?: never,"kind"?: string,"ok"?: boolean,"problem"?: string | null,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "builder_research_reads_builder_id_fkey"
      columns: ["builder_id"]
isOneToOne: false
      referencedRelation: "builders"
      referencedColumns: ["id"]
    }
                  ]
                },"builders": {
                  Row: {
                    "active": boolean,"contact_person": string | null,"created_at": string,"description": string | null,"email": string,"established_year": number | null,"id": string,"invited_at": string | null,"kind": string,"logo_path": string | null,"logo_url": string | null,"name": string,"onboarded_at": string | null,"phone": string | null,"projects_delivered": number | null,"tagline": string | null,"updated_at": string,"user_id": string | null,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"contact_person"?: string | null,"created_at"?: string,"description"?: string | null,"email": string,"established_year"?: number | null,"id"?: string,"invited_at"?: string | null,"kind"?: string,"logo_path"?: string | null,"logo_url"?: string | null,"name": string,"onboarded_at"?: string | null,"phone"?: string | null,"projects_delivered"?: number | null,"tagline"?: string | null,"updated_at"?: string,"user_id"?: string | null,"website"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"contact_person"?: string | null,"created_at"?: string,"description"?: string | null,"email"?: string,"established_year"?: number | null,"id"?: string,"invited_at"?: string | null,"kind"?: string,"logo_path"?: string | null,"logo_url"?: string | null,"name"?: string,"onboarded_at"?: string | null,"phone"?: string | null,"projects_delivered"?: number | null,"tagline"?: string | null,"updated_at"?: string,"user_id"?: string | null,"website"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"cities": {
                  Row: {
                    "created_at": string,"id": string,"key": string,"name": string,"state": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"key": string,"name": string,"state"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"key"?: string,"name"?: string,"state"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"content_categories": {
                  Row: {
                    "active": boolean,"created_at": string,"id": string,"module": string,"name": string,"slug": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"module": string,"name": string,"slug": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"module"?: string,"name"?: string,"slug"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"crm_api_logs": {
                  Row: {
                    "attempt": number,"created_at": string,"form_name": string | null,"http_status": number | null,"id": string,"integration_id": string | null,"integration_name": string,"outcome": string,"response_snippet": string | null,"submission_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt"?: number,"created_at"?: string,"form_name"?: string | null,"http_status"?: number | null,"id"?: string,"integration_id"?: string | null,"integration_name": string,"outcome": string,"response_snippet"?: string | null,"submission_id"?: string | null
                  }
                  Update: {
                    "attempt"?: number,"created_at"?: string,"form_name"?: string | null,"http_status"?: number | null,"id"?: string,"integration_id"?: string | null,"integration_name"?: string,"outcome"?: string,"response_snippet"?: string | null,"submission_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "crm_api_logs_integration_id_fkey"
      columns: ["integration_id"]
isOneToOne: false
      referencedRelation: "crm_integrations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crm_api_logs_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: false
      referencedRelation: "form_submissions"
      referencedColumns: ["id"]
    }
                  ]
                },"crm_integration_secrets": {
                  Row: {
                    "access_token": string | null,"api_key": string | null,"api_secret": string | null,"integration_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access_token"?: string | null,"api_key"?: string | null,"api_secret"?: string | null,"integration_id": string,"updated_at"?: string
                  }
                  Update: {
                    "access_token"?: string | null,"api_key"?: string | null,"api_secret"?: string | null,"integration_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crm_integration_secrets_integration_id_fkey"
      columns: ["integration_id"]
isOneToOne: true
      referencedRelation: "crm_integrations"
      referencedColumns: ["id"]
    }
                  ]
                },"crm_integrations": {
                  Row: {
                    "active": boolean,"base_url": string,"body_mapping": NonNullable<Json>,"created_at": string,"endpoint": string | null,"headers": NonNullable<Json>,"id": string,"lead_id_path": string | null,"lead_source": string | null,"method": string,"name": string,"project_codes": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"base_url": string,"body_mapping"?: NonNullable<Json>,"created_at"?: string,"endpoint"?: string | null,"headers"?: NonNullable<Json>,"id"?: string,"lead_id_path"?: string | null,"lead_source"?: string | null,"method"?: string,"name": string,"project_codes"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"base_url"?: string,"body_mapping"?: NonNullable<Json>,"created_at"?: string,"endpoint"?: string | null,"headers"?: NonNullable<Json>,"id"?: string,"lead_id_path"?: string | null,"lead_source"?: string | null,"method"?: string,"name"?: string,"project_codes"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"customer_search_needs": {
                  Row: {
                    "areas": (string)[],"bedrooms": number | null,"budget_max": number | null,"budget_min": number | null,"city": string | null,"consented_at": string | null,"deal": string | null,"declined_at": string | null,"email_matches": boolean,"kinds": (string)[],"liked": (string)[],"liked_kinds": (string)[],"match_emails_declined_at": string | null,"match_emails_no_email_shown_at": string | null,"match_emails_sent_at": string | null,"move_in": string | null,"note": string | null,"skipped": (string)[],"status": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "areas"?: (string)[],"bedrooms"?: number | null,"budget_max"?: number | null,"budget_min"?: number | null,"city"?: string | null,"consented_at"?: string | null,"deal"?: string | null,"declined_at"?: string | null,"email_matches"?: boolean,"kinds"?: (string)[],"liked"?: (string)[],"liked_kinds"?: (string)[],"match_emails_declined_at"?: string | null,"match_emails_no_email_shown_at"?: string | null,"match_emails_sent_at"?: string | null,"move_in"?: string | null,"note"?: string | null,"skipped"?: (string)[],"status"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "areas"?: (string)[],"bedrooms"?: number | null,"budget_max"?: number | null,"budget_min"?: number | null,"city"?: string | null,"consented_at"?: string | null,"deal"?: string | null,"declined_at"?: string | null,"email_matches"?: boolean,"kinds"?: (string)[],"liked"?: (string)[],"liked_kinds"?: (string)[],"match_emails_declined_at"?: string | null,"match_emails_no_email_shown_at"?: string | null,"match_emails_sent_at"?: string | null,"move_in"?: string | null,"note"?: string | null,"skipped"?: (string)[],"status"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"enquiries": {
                  Row: {
                    "created_at": string,"email": string | null,"id": string,"message": string | null,"name": string,"phone": string,"property_id": string,"referral_kind": string | null,"status": string,"status_changed_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"id"?: string,"message"?: string | null,"name": string,"phone": string,"property_id": string,"referral_kind"?: string | null,"status"?: string,"status_changed_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"id"?: string,"message"?: string | null,"name"?: string,"phone"?: string,"property_id"?: string,"referral_kind"?: string | null,"status"?: string,"status_changed_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "enquiries_property_id_fkey"
      columns: ["property_id"]
isOneToOne: false
      referencedRelation: "properties"
      referencedColumns: ["id"]
    }
                  ]
                },"faqs": {
                  Row: {
                    "answer": string,"category_id": string,"created_at": string,"deleted_at": string | null,"id": string,"question": string,"search_vector": unknown,"sort_order": number,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer": string,"category_id": string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"question": string,"search_vector"?: never,"sort_order"?: number,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "answer"?: string,"category_id"?: string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"question"?: string,"search_vector"?: never,"sort_order"?: number,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "faqs_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "content_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"form_submissions": {
                  Row: {
                    "created_at": string,"crm_attempts": number,"crm_claimed_until": string | null,"crm_http_status": number | null,"crm_integration_id": string | null,"crm_lead_id": string | null,"crm_status": string,"data": NonNullable<Json>,"email": string | null,"files": NonNullable<Json>,"form_id": string | null,"form_name": string,"id": string,"idempotency_key": string | null,"last_error": string | null,"mobile": string | null,"name": string | null,"next_retry_at": string | null,"project_id": string | null,"project_lead_id": string | null,"source": string | null,"visitor_hash": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"crm_attempts"?: number,"crm_claimed_until"?: string | null,"crm_http_status"?: number | null,"crm_integration_id"?: string | null,"crm_lead_id"?: string | null,"crm_status"?: string,"data"?: NonNullable<Json>,"email"?: string | null,"files"?: NonNullable<Json>,"form_id"?: string | null,"form_name": string,"id"?: string,"idempotency_key"?: string | null,"last_error"?: string | null,"mobile"?: string | null,"name"?: string | null,"next_retry_at"?: string | null,"project_id"?: string | null,"project_lead_id"?: string | null,"source"?: string | null,"visitor_hash"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"crm_attempts"?: number,"crm_claimed_until"?: string | null,"crm_http_status"?: number | null,"crm_integration_id"?: string | null,"crm_lead_id"?: string | null,"crm_status"?: string,"data"?: NonNullable<Json>,"email"?: string | null,"files"?: NonNullable<Json>,"form_id"?: string | null,"form_name"?: string,"id"?: string,"idempotency_key"?: string | null,"last_error"?: string | null,"mobile"?: string | null,"name"?: string | null,"next_retry_at"?: string | null,"project_id"?: string | null,"project_lead_id"?: string | null,"source"?: string | null,"visitor_hash"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "form_submissions_crm_integration_id_fkey"
      columns: ["crm_integration_id"]
isOneToOne: false
      referencedRelation: "crm_integrations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "form_submissions_form_id_fkey"
      columns: ["form_id"]
isOneToOne: false
      referencedRelation: "forms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "form_submissions_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "form_submissions_project_lead_id_fkey"
      columns: ["project_lead_id"]
isOneToOne: false
      referencedRelation: "project_leads"
      referencedColumns: ["id"]
    }
                  ]
                },"forms": {
                  Row: {
                    "active": boolean,"button_text": string | null,"created_at": string,"crm_integration_id": string | null,"fields": NonNullable<Json>,"id": string,"kind": string,"name": string,"placement": string,"project_id": string | null,"slug": string,"success_message": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"button_text"?: string | null,"created_at"?: string,"crm_integration_id"?: string | null,"fields"?: NonNullable<Json>,"id"?: string,"kind": string,"name": string,"placement"?: string,"project_id"?: string | null,"slug": string,"success_message"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"button_text"?: string | null,"created_at"?: string,"crm_integration_id"?: string | null,"fields"?: NonNullable<Json>,"id"?: string,"kind"?: string,"name"?: string,"placement"?: string,"project_id"?: string | null,"slug"?: string,"success_message"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "forms_crm_integration_id_fkey"
      columns: ["crm_integration_id"]
isOneToOne: false
      referencedRelation: "crm_integrations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "forms_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"idempotency_keys": {
                  Row: {
                    "created_at": string,"key": string,"result": Json | null,"scope": string,"subject": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"key": string,"result"?: Json | null,"scope": string,"subject": string
                  }
                  Update: {
                    "created_at"?: string,"key"?: string,"result"?: Json | null,"scope"?: string,"subject"?: string
                  }
                  Relationships: [
                    
                  ]
                },"interest_actions": {
                  Row: {
                    "action": string,"created_at": string,"id": string,"points": number,"project_id": string | null,"property_id": string | null,"source": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"created_at"?: string,"id"?: string,"points": number,"project_id"?: string | null,"property_id"?: string | null,"source": string,"user_id": string
                  }
                  Update: {
                    "action"?: string,"created_at"?: string,"id"?: string,"points"?: number,"project_id"?: string | null,"property_id"?: string | null,"source"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "interest_actions_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "interest_actions_property_id_fkey"
      columns: ["property_id"]
isOneToOne: false
      referencedRelation: "properties"
      referencedColumns: ["id"]
    }
                  ]
                },"interest_shares": {
                  Row: {
                    "builder_id": string,"created_at": string,"enquiry_id": string | null,"id": string,"note": string | null,"project_id": string | null,"project_lead_id": string | null,"property_id": string | null,"referral_kind": string,"shared_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "builder_id": string,"created_at"?: string,"enquiry_id"?: string | null,"id"?: string,"note"?: string | null,"project_id"?: string | null,"project_lead_id"?: string | null,"property_id"?: string | null,"referral_kind": string,"shared_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "builder_id"?: string,"created_at"?: string,"enquiry_id"?: string | null,"id"?: string,"note"?: string | null,"project_id"?: string | null,"project_lead_id"?: string | null,"property_id"?: string | null,"referral_kind"?: string,"shared_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "interest_shares_builder_id_fkey"
      columns: ["builder_id"]
isOneToOne: false
      referencedRelation: "builders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "interest_shares_enquiry_id_fkey"
      columns: ["enquiry_id"]
isOneToOne: false
      referencedRelation: "enquiries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "interest_shares_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "interest_shares_project_lead_id_fkey"
      columns: ["project_lead_id"]
isOneToOne: false
      referencedRelation: "project_leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "interest_shares_property_id_fkey"
      columns: ["property_id"]
isOneToOne: false
      referencedRelation: "properties"
      referencedColumns: ["id"]
    }
                  ]
                },"interest_states": {
                  Row: {
                    "call_back_at": string | null,"closed_at": string | null,"created_at": string,"id": string,"not_now_count": number,"notice_shown_at": string | null,"paused_until": string | null,"project_id": string | null,"property_id": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "call_back_at"?: string | null,"closed_at"?: string | null,"created_at"?: string,"id"?: string,"not_now_count"?: number,"notice_shown_at"?: string | null,"paused_until"?: string | null,"project_id"?: string | null,"property_id"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "call_back_at"?: string | null,"closed_at"?: string | null,"created_at"?: string,"id"?: string,"not_now_count"?: number,"notice_shown_at"?: string | null,"paused_until"?: string | null,"project_id"?: string | null,"property_id"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "interest_states_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "interest_states_property_id_fkey"
      columns: ["property_id"]
isOneToOne: false
      referencedRelation: "properties"
      referencedColumns: ["id"]
    }
                  ]
                },"internal_cron_tokens": {
                  Row: {
                    "created_at": string,"name": string,"token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"name": string,"token": string
                  }
                  Update: {
                    "created_at"?: string,"name"?: string,"token"?: string
                  }
                  Relationships: [
                    
                  ]
                },"job_postings": {
                  Row: {
                    "apply_email": string | null,"apply_url": string | null,"closes_at": string | null,"created_at": string,"deleted_at": string | null,"department_id": string,"description": string,"employment_type": string,"experience": string,"id": string,"location": string,"posted_at": string | null,"requirements": string,"responsibilities": string,"salary_note": string | null,"search_vector": unknown,"slug": string,"status": string,"summary": string,"title": string,"updated_at": string,"work_mode": string
                  }
                  ComputedFields: never
                  Insert: {
                    "apply_email"?: string | null,"apply_url"?: string | null,"closes_at"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"department_id": string,"description"?: string,"employment_type": string,"experience"?: string,"id"?: string,"location": string,"posted_at"?: string | null,"requirements"?: string,"responsibilities"?: string,"salary_note"?: string | null,"search_vector"?: never,"slug": string,"status"?: string,"summary"?: string,"title": string,"updated_at"?: string,"work_mode": string
                  }
                  Update: {
                    "apply_email"?: string | null,"apply_url"?: string | null,"closes_at"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"department_id"?: string,"description"?: string,"employment_type"?: string,"experience"?: string,"id"?: string,"location"?: string,"posted_at"?: string | null,"requirements"?: string,"responsibilities"?: string,"salary_note"?: string | null,"search_vector"?: never,"slug"?: string,"status"?: string,"summary"?: string,"title"?: string,"updated_at"?: string,"work_mode"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_postings_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "content_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_inbox": {
                  Row: {
                    "campaign": string | null,"created_at": string,"created_by": string | null,"discard_reason": string | null,"discarded_at": string | null,"discarded_by": string | null,"email": string | null,"id": string,"kind": string,"message": string | null,"name": string | null,"origin": string,"phone": string | null,"platform_form_id": string | null,"platform_lead_id": string | null,"project_id": string | null,"project_lead_id": string | null,"sent_at": string | null,"sent_by": string | null,"source": string,"state": string,"updated_at": string,"updated_by": string | null,"visit_date": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign"?: string | null,"created_at"?: string,"created_by"?: string | null,"discard_reason"?: string | null,"discarded_at"?: string | null,"discarded_by"?: string | null,"email"?: string | null,"id"?: string,"kind"?: string,"message"?: string | null,"name"?: string | null,"origin"?: string,"phone"?: string | null,"platform_form_id"?: string | null,"platform_lead_id"?: string | null,"project_id"?: string | null,"project_lead_id"?: string | null,"sent_at"?: string | null,"sent_by"?: string | null,"source": string,"state"?: string,"updated_at"?: string,"updated_by"?: string | null,"visit_date"?: string | null
                  }
                  Update: {
                    "campaign"?: string | null,"created_at"?: string,"created_by"?: string | null,"discard_reason"?: string | null,"discarded_at"?: string | null,"discarded_by"?: string | null,"email"?: string | null,"id"?: string,"kind"?: string,"message"?: string | null,"name"?: string | null,"origin"?: string,"phone"?: string | null,"platform_form_id"?: string | null,"platform_lead_id"?: string | null,"project_id"?: string | null,"project_lead_id"?: string | null,"sent_at"?: string | null,"sent_by"?: string | null,"source"?: string,"state"?: string,"updated_at"?: string,"updated_by"?: string | null,"visit_date"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_inbox_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_inbox_project_lead_id_fkey"
      columns: ["project_lead_id"]
isOneToOne: false
      referencedRelation: "project_leads"
      referencedColumns: ["id"]
    }
                  ]
                },"listing_media": {
                  Row: {
                    "alt_text": string | null,"bytes": number,"created_at": string,"height": number,"id": string,"is_cover": boolean,"listing_id": string,"mime": string,"position": number,"storage_path": string,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "alt_text"?: string | null,"bytes": number,"created_at"?: string,"height": number,"id"?: string,"is_cover"?: boolean,"listing_id": string,"mime": string,"position"?: number,"storage_path": string,"width": number
                  }
                  Update: {
                    "alt_text"?: string | null,"bytes"?: number,"created_at"?: string,"height"?: number,"id"?: string,"is_cover"?: boolean,"listing_id"?: string,"mime"?: string,"position"?: number,"storage_path"?: string,"width"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "listing_media_listing_id_fkey"
      columns: ["listing_id"]
isOneToOne: false
      referencedRelation: "properties"
      referencedColumns: ["id"]
    }
                  ]
                },"places_usage_daily": {
                  Row: {
                    "api": string,"caller": string,"calls": number,"day": string,"outcome": string
                  }
                  ComputedFields: never
                  Insert: {
                    "api": string,"caller": string,"calls"?: number,"day": string,"outcome": string
                  }
                  Update: {
                    "api"?: string,"caller"?: string,"calls"?: number,"day"?: string,"outcome"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "builder_contact": boolean,"builder_contact_changed_at": string | null,"contact_email": string | null,"created_at": string,"email_verified_at": string | null,"full_name": string | null,"id": string,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "builder_contact"?: boolean,"builder_contact_changed_at"?: string | null,"contact_email"?: string | null,"created_at"?: string,"email_verified_at"?: string | null,"full_name"?: string | null,"id": string,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "builder_contact"?: boolean,"builder_contact_changed_at"?: string | null,"contact_email"?: string | null,"created_at"?: string,"email_verified_at"?: string | null,"full_name"?: string | null,"id"?: string,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"project_events": {
                  Row: {
                    "created_at": string,"event_type": string,"id": string,"project_id": string,"visitor_hash": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_type": string,"id"?: string,"project_id": string,"visitor_hash"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"event_type"?: string,"id"?: string,"project_id"?: string,"visitor_hash"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_events_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"project_leads": {
                  Row: {
                    "created_at": string,"email": string | null,"id": string,"kind": string,"message": string | null,"name": string,"phone": string,"project_id": string,"referral_kind": string | null,"status": string,"updated_at": string,"user_id": string | null,"visit_date": string | null,"visitor_hash": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"id"?: string,"kind": string,"message"?: string | null,"name": string,"phone": string,"project_id": string,"referral_kind"?: string | null,"status"?: string,"updated_at"?: string,"user_id"?: string | null,"visit_date"?: string | null,"visitor_hash"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"id"?: string,"kind"?: string,"message"?: string | null,"name"?: string,"phone"?: string,"project_id"?: string,"referral_kind"?: string | null,"status"?: string,"updated_at"?: string,"user_id"?: string | null,"visit_date"?: string | null,"visitor_hash"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_leads_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"project_price_trends": {
                  Row: {
                    "created_at": string,"id": string,"month": string,"price_per_sqft": number,"project_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"month": string,"price_per_sqft": number,"project_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"month"?: string,"price_per_sqft"?: number,"project_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_price_trends_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"project_units": {
                  Row: {
                    "area_sqft": number | null,"available_from": string | null,"bhk": number | null,"created_at": string,"facing": string | null,"floor_number": number | null,"floor_plan_path": string | null,"id": string,"price": number | null,"project_id": string,"status": string,"unit_number": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "area_sqft"?: number | null,"available_from"?: string | null,"bhk"?: number | null,"created_at"?: string,"facing"?: string | null,"floor_number"?: number | null,"floor_plan_path"?: string | null,"id"?: string,"price"?: number | null,"project_id": string,"status"?: string,"unit_number": string,"updated_at"?: string
                  }
                  Update: {
                    "area_sqft"?: number | null,"available_from"?: string | null,"bhk"?: number | null,"created_at"?: string,"facing"?: string | null,"floor_number"?: number | null,"floor_plan_path"?: string | null,"id"?: string,"price"?: number | null,"project_id"?: string,"status"?: string,"unit_number"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_units_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"projects": {
                  Row: {
                    "address": string | null,"advantages": (string)[],"amenities": (string)[],"area_max_sqft": number | null,"area_min_sqft": number | null,"bhk_options": (number)[],"brochure_path": string | null,"builder_id": string,"city": string,"contact_phone": string | null,"created_at": string,"description": string | null,"elevation": Json | null,"elevation_previous": Json | null,"elevations": (string)[],"extra_fields": NonNullable<Json>,"featured": boolean,"featured_from": string | null,"featured_until": string | null,"floor_count": number | null,"floor_plans": (string)[],"form_id": string | null,"id": string,"images": (string)[],"land_area_acres": number | null,"latitude": number | null,"locality": string,"location": unknown,"longitude": number | null,"maintenance_per_month": number | null,"moderated_at": string | null,"moderated_by": string | null,"moderation": string,"name": string,"nearby": (string)[],"offer_type": string | null,"plot_images": (string)[],"plot_status": string | null,"possession_date": string | null,"price": number | null,"price_type": string | null,"project_status": string | null,"project_type": string | null,"property_type": string | null,"published": boolean,"rejection_reason": string | null,"rera_applicable": boolean,"rera_applied_on": string | null,"rera_not_applicable_reason": string | null,"rera_number": string | null,"rera_number_added_at": string | null,"rera_status": string,"sale_type": string | null,"security_deposit": number | null,"seo_description": string | null,"seo_title": string | null,"slug": string,"specifications": string | null,"total_units": number | null,"tower_count": number | null,"updated_at": string,"videos": (string)[],"villa_type": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"advantages"?: (string)[],"amenities"?: (string)[],"area_max_sqft"?: number | null,"area_min_sqft"?: number | null,"bhk_options"?: (number)[],"brochure_path"?: string | null,"builder_id"?: string,"city"?: string,"contact_phone"?: string | null,"created_at"?: string,"description"?: string | null,"elevation"?: Json | null,"elevation_previous"?: Json | null,"elevations"?: (string)[],"extra_fields"?: NonNullable<Json>,"featured"?: boolean,"featured_from"?: string | null,"featured_until"?: string | null,"floor_count"?: number | null,"floor_plans"?: (string)[],"form_id"?: string | null,"id"?: string,"images"?: (string)[],"land_area_acres"?: number | null,"latitude"?: number | null,"locality": string,"location"?: never,"longitude"?: number | null,"maintenance_per_month"?: number | null,"moderated_at"?: string | null,"moderated_by"?: string | null,"moderation"?: string,"name": string,"nearby"?: (string)[],"offer_type"?: string | null,"plot_images"?: (string)[],"plot_status"?: string | null,"possession_date"?: string | null,"price"?: number | null,"price_type"?: string | null,"project_status"?: string | null,"project_type"?: string | null,"property_type"?: string | null,"published"?: boolean,"rejection_reason"?: string | null,"rera_applicable"?: boolean,"rera_applied_on"?: string | null,"rera_not_applicable_reason"?: string | null,"rera_number"?: string | null,"rera_number_added_at"?: string | null,"rera_status"?: string,"sale_type"?: string | null,"security_deposit"?: number | null,"seo_description"?: string | null,"seo_title"?: string | null,"slug": string,"specifications"?: string | null,"total_units"?: number | null,"tower_count"?: number | null,"updated_at"?: string,"videos"?: (string)[],"villa_type"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"advantages"?: (string)[],"amenities"?: (string)[],"area_max_sqft"?: number | null,"area_min_sqft"?: number | null,"bhk_options"?: (number)[],"brochure_path"?: string | null,"builder_id"?: string,"city"?: string,"contact_phone"?: string | null,"created_at"?: string,"description"?: string | null,"elevation"?: Json | null,"elevation_previous"?: Json | null,"elevations"?: (string)[],"extra_fields"?: NonNullable<Json>,"featured"?: boolean,"featured_from"?: string | null,"featured_until"?: string | null,"floor_count"?: number | null,"floor_plans"?: (string)[],"form_id"?: string | null,"id"?: string,"images"?: (string)[],"land_area_acres"?: number | null,"latitude"?: number | null,"locality"?: string,"location"?: never,"longitude"?: number | null,"maintenance_per_month"?: number | null,"moderated_at"?: string | null,"moderated_by"?: string | null,"moderation"?: string,"name"?: string,"nearby"?: (string)[],"offer_type"?: string | null,"plot_images"?: (string)[],"plot_status"?: string | null,"possession_date"?: string | null,"price"?: number | null,"price_type"?: string | null,"project_status"?: string | null,"project_type"?: string | null,"property_type"?: string | null,"published"?: boolean,"rejection_reason"?: string | null,"rera_applicable"?: boolean,"rera_applied_on"?: string | null,"rera_not_applicable_reason"?: string | null,"rera_number"?: string | null,"rera_number_added_at"?: string | null,"rera_status"?: string,"sale_type"?: string | null,"security_deposit"?: number | null,"seo_description"?: string | null,"seo_title"?: string | null,"slug"?: string,"specifications"?: string | null,"total_units"?: number | null,"tower_count"?: number | null,"updated_at"?: string,"videos"?: (string)[],"villa_type"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "projects_builder_id_fkey"
      columns: ["builder_id"]
isOneToOne: false
      referencedRelation: "builders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_form_id_fkey"
      columns: ["form_id"]
isOneToOne: false
      referencedRelation: "forms"
      referencedColumns: ["id"]
    }
                  ]
                },"properties": {
                  Row: {
                    "address": string | null,"amenities": (string)[],"area_sqft": number | null,"available_from": string | null,"bathrooms": number | null,"bhk": number | null,"city": string | null,"closed_at": string | null,"created_at": string,"description": string | null,"featured": boolean,"featured_from": string | null,"featured_until": string | null,"furnishing": string | null,"id": string,"listing_type": string | null,"locality": string | null,"location": unknown,"moderated_at": string | null,"moderated_by": string | null,"owner_id": string,"pincode": string | null,"price": number | null,"property_type": string | null,"public_location": unknown,"published_at": string | null,"rejection_reason": string | null,"search_vector": unknown,"short_id": string,"slug": string,"state": string | null,"status": string,"submitted_at": string | null,"title": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"amenities"?: (string)[],"area_sqft"?: number | null,"available_from"?: string | null,"bathrooms"?: number | null,"bhk"?: number | null,"city"?: string | null,"closed_at"?: string | null,"created_at"?: string,"description"?: string | null,"featured"?: boolean,"featured_from"?: string | null,"featured_until"?: string | null,"furnishing"?: string | null,"id"?: string,"listing_type"?: string | null,"locality"?: string | null,"location"?: unknown,"moderated_at"?: string | null,"moderated_by"?: string | null,"owner_id"?: string,"pincode"?: string | null,"price"?: number | null,"property_type"?: string | null,"public_location"?: never,"published_at"?: string | null,"rejection_reason"?: string | null,"search_vector"?: never,"short_id": string,"slug": string,"state"?: string | null,"status"?: string,"submitted_at"?: string | null,"title"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"amenities"?: (string)[],"area_sqft"?: number | null,"available_from"?: string | null,"bathrooms"?: number | null,"bhk"?: number | null,"city"?: string | null,"closed_at"?: string | null,"created_at"?: string,"description"?: string | null,"featured"?: boolean,"featured_from"?: string | null,"featured_until"?: string | null,"furnishing"?: string | null,"id"?: string,"listing_type"?: string | null,"locality"?: string | null,"location"?: unknown,"moderated_at"?: string | null,"moderated_by"?: string | null,"owner_id"?: string,"pincode"?: string | null,"price"?: number | null,"property_type"?: string | null,"public_location"?: never,"published_at"?: string | null,"rejection_reason"?: string | null,"search_vector"?: never,"short_id"?: string,"slug"?: string,"state"?: string | null,"status"?: string,"submitted_at"?: string | null,"title"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"public_rate_limits": {
                  Row: {
                    "hits": number,"scope": string,"subject_hash": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "hits"?: number,"scope": string,"subject_hash": string,"window_start": string
                  }
                  Update: {
                    "hits"?: number,"scope"?: string,"subject_hash"?: string,"window_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"saved_projects": {
                  Row: {
                    "created_at": string,"id": string,"project_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"project_id": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"project_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_projects_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_properties": {
                  Row: {
                    "created_at": string,"id": string,"property_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"property_id": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"property_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_properties_property_id_fkey"
      columns: ["property_id"]
isOneToOne: false
      referencedRelation: "properties"
      referencedColumns: ["id"]
    }
                  ]
                },"site_settings": {
                  Row: {
                    "key": string,"updated_at": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"updated_at"?: string,"value": NonNullable<Json>
                  }
                  Update: {
                    "key"?: string,"updated_at"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"sponsor_seen": {
                  Row: {
                    "day": string,"kind": string,"slot": string,"sponsor_key": string,"visitor_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"kind": string,"slot": string,"sponsor_key": string,"visitor_hash": string
                  }
                  Update: {
                    "day"?: string,"kind"?: string,"slot"?: string,"sponsor_key"?: string,"visitor_hash"?: string
                  }
                  Relationships: [
                    
                  ]
                },"sponsor_stats": {
                  Row: {
                    "clicks": number,"day": string,"slot": string,"sponsor_key": string,"views": number
                  }
                  ComputedFields: never
                  Insert: {
                    "clicks"?: number,"day": string,"slot": string,"sponsor_key": string,"views"?: number
                  }
                  Update: {
                    "clicks"?: number,"day"?: string,"slot"?: string,"sponsor_key"?: string,"views"?: number
                  }
                  Relationships: [
                    
                  ]
                },"user_roles": {
                  Row: {
                    "created_at": string,"id": string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"role"?: Database["public"]['Enums']["app_role"],"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "admin_ai_assistant_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_ai_chat_measures":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_ai_problem_reports":
{ Args: { "p_include_resolved"?: boolean }; Returns: Json
                           },
"admin_builder_ai_usage":
{ Args: { "p_hours"?: number }; Returns: Json
                           },
"admin_builder_overview":
{ Args: Record<PropertyKey, never>; Returns: {
              "active": boolean,"contact_person": string,"description": string,"email": string,"established_year": number,"id": string,"invited_at": string,"kind": string,"last_sign_in_at": string,"leads": number,"logo_path": string,"logo_url": string,"name": string,"phone": string,"projects": number,"projects_delivered": number,"tagline": string,"website": string
            }[]
                           },
"admin_builders":
{ Args: Record<PropertyKey, never>; Returns: {
              "active": boolean,
"contact_person": string | null,
"created_at": string,
"description": string | null,
"email": string,
"established_year": number | null,
"id": string,
"invited_at": string | null,
"kind": string,
"logo_path": string | null,
"logo_url": string | null,
"name": string,
"onboarded_at": string | null,
"phone": string | null,
"projects_delivered": number | null,
"tagline": string | null,
"updated_at": string,
"user_id": string | null,
"website": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "builders"
        isOneToOne: false
        isSetofReturn: true
      } },
"admin_buyer_interest":
{ Args: { "p_closed"?: boolean }; Returns: {
              "builder_id": string,"builder_kind": string,"builder_name": string,"call_back_at": string,"closed_at": string,"customer_name": string,"earned": Json,"enquired_at": string,"last_at": string,"opted_in": boolean,"points": number,"shared_at": string,"shared_this_week": number,"target_key": string,"target_kind": string,"target_name": string,"user_id": string
            }[]
                           },
"admin_close_interest":
{ Args: { "p_closed": boolean,"p_key": string,"p_kind": string,"p_user_id": string }; Returns: undefined
                           },
"admin_crm_integrations":
{ Args: Record<PropertyKey, never>; Returns: {
              "active": boolean,"base_url": string,"body_mapping": Json,"created_at": string,"endpoint": string,"forms": number,"has_access_token": boolean,"has_api_key": boolean,"has_api_secret": boolean,"headers": Json,"id": string,"lead_id_path": string,"lead_source": string,"method": string,"name": string,"project_codes": Json,"updated_at": string
            }[]
                           },
"admin_delete_ai_problem":
{ Args: { "p_id": string }; Returns: undefined
                           },
"admin_discard_inbox_lead":
{ Args: { "p_id": string,"p_reason": string }; Returns: undefined
                           },
"admin_feedback_counts":
{ Args: Record<PropertyKey, never>; Returns: {
              "not_reviewed": number,"total": number
            }[]
                           },
"admin_feedback_list":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_state"?: string }; Returns: {
              "builder_id": string,"builder_kind": string,"builder_name": string,"created_at": string,"id": string,"message": string,"reviewed_at": string,"total_count": number
            }[]
                           },
"admin_forms":
{ Args: Record<PropertyKey, never>; Returns: {
              "active": boolean,
"button_text": string | null,
"created_at": string,
"crm_integration_id": string | null,
"fields": NonNullable<Json>,
"id": string,
"kind": string,
"name": string,
"placement": string,
"project_id": string | null,
"slug": string,
"success_message": string | null,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "forms"
        isOneToOne: false
        isSetofReturn: true
      } },
"admin_inbox_duplicates":
{ Args: { "p_exclude"?: string,"p_phone": string,"p_project_id": string }; Returns: {
              "last_lead_at": string,"waiting": number
            }[]
                           },
"admin_listing_counts":
{ Args: Record<PropertyKey, never>; Returns: {
              "approved": number,"closed": number,"pending": number,"rejected": number,"total": number
            }[]
                           },
"admin_listing_localities":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"admin_listing_queue":
{ Args: { "p_after_at"?: string,"p_after_id"?: string,"p_kind"?: string,"p_limit"?: number,"p_locality"?: string,"p_tab"?: string }; Returns: {
              "address": string,"amenities": (string)[],"area_sqft": number,"bathrooms": number,"bhk": number,"city": string,"description": string,"featured": boolean,"featured_from": string,"featured_until": string,"furnishing": string,"id": string,"listing_type": string,"locality": string,"owner_email": string,"owner_name": string,"photos": Json,"pincode": string,"price": number,"property_type": string,"rejection_reason": string,"short_id": string,"status": string,"submitted_at": string,"title": string
            }[]
                           },
"admin_overview":
{ Args: { "p_from": string,"p_to": string }; Returns: Json
                           },
"admin_places_usage":
{ Args: { "p_from": string,"p_to": string }; Returns: Json
                           },
"admin_project_elevation":
{ Args: { "p_project": string }; Returns: Json
                           },
"admin_project_overview":
{ Args: Record<PropertyKey, never>; Returns: {
              "builder_id": string,"builder_name": string,"cover": string,"created_at": string,"featured": boolean,"featured_from": string,"featured_until": string,"id": string,"leads": number,"locality": string,"moderation": string,"name": string,"offer_type": string,"price": number,"price_type": string,"published": boolean,"sale_type": string,"slug": string
            }[]
                           },
"admin_projects":
{ Args: Record<PropertyKey, never>; Returns: {
              "address": string | null,
"advantages": (string)[],
"amenities": (string)[],
"area_max_sqft": number | null,
"area_min_sqft": number | null,
"bhk_options": (number)[],
"brochure_path": string | null,
"builder_id": string,
"city": string,
"contact_phone": string | null,
"created_at": string,
"description": string | null,
"elevation": Json | null,
"elevation_previous": Json | null,
"elevations": (string)[],
"extra_fields": NonNullable<Json>,
"featured": boolean,
"featured_from": string | null,
"featured_until": string | null,
"floor_count": number | null,
"floor_plans": (string)[],
"form_id": string | null,
"id": string,
"images": (string)[],
"land_area_acres": number | null,
"latitude": number | null,
"locality": string,
"location": unknown,
"longitude": number | null,
"maintenance_per_month": number | null,
"moderated_at": string | null,
"moderated_by": string | null,
"moderation": string,
"name": string,
"nearby": (string)[],
"offer_type": string | null,
"plot_images": (string)[],
"plot_status": string | null,
"possession_date": string | null,
"price": number | null,
"price_type": string | null,
"project_status": string | null,
"project_type": string | null,
"property_type": string | null,
"published": boolean,
"rejection_reason": string | null,
"rera_applicable": boolean,
"rera_applied_on": string | null,
"rera_not_applicable_reason": string | null,
"rera_number": string | null,
"rera_number_added_at": string | null,
"rera_status": string,
"sale_type": string | null,
"security_deposit": number | null,
"seo_description": string | null,
"seo_title": string | null,
"slug": string,
"specifications": string | null,
"total_units": number | null,
"tower_count": number | null,
"updated_at": string,
"videos": (string)[],
"villa_type": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "projects"
        isOneToOne: false
        isSetofReturn: true
      } },
"admin_properties":
{ Args: Record<PropertyKey, never>; Returns: {
              "address": string | null,
"amenities": (string)[],
"area_sqft": number | null,
"available_from": string | null,
"bathrooms": number | null,
"bhk": number | null,
"city": string | null,
"closed_at": string | null,
"created_at": string,
"description": string | null,
"featured": boolean,
"featured_from": string | null,
"featured_until": string | null,
"furnishing": string | null,
"id": string,
"listing_type": string | null,
"locality": string | null,
"location": unknown,
"moderated_at": string | null,
"moderated_by": string | null,
"owner_id": string,
"pincode": string | null,
"price": number | null,
"property_type": string | null,
"public_location": unknown,
"published_at": string | null,
"rejection_reason": string | null,
"search_vector": unknown,
"short_id": string,
"slug": string,
"state": string | null,
"status": string,
"submitted_at": string | null,
"title": string | null,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "properties"
        isOneToOne: false
        isSetofReturn: true
      } },
"admin_rera_follow_ups":
{ Args: Record<PropertyKey, never>; Returns: {
              "builder_name": string,"id": string,"moderation": string,"name": string,"rera_applied_on": string,"rera_number": string,"rera_number_added_at": string,"rera_status": string,"slug": string
            }[]
                           },
"admin_review_ai_problem":
{ Args: { "p_id": string,"p_note": string,"p_resolved": boolean }; Returns: undefined
                           },
"admin_save_inbox_lead":
{ Args: { "p_campaign"?: string,"p_email"?: string,"p_id"?: string,"p_kind": string,"p_message"?: string,"p_name"?: string,"p_phone"?: string,"p_project_id"?: string,"p_source"?: string,"p_visit_date"?: string }; Returns: string
                           },
"admin_send_inbox_lead":
{ Args: { "p_id": string }; Returns: string
                           },
"admin_set_builder_ai_block":
{ Args: { "p_blocked": boolean,"p_builder_id": string }; Returns: undefined
                           },
"admin_set_feedback_reviewed":
{ Args: { "p_id": string,"p_reviewed": boolean }; Returns: boolean
                           },
"admin_set_project_elevation":
{ Args: { "p_description": Json,"p_project": string }; Returns: Json
                           },
"admin_share_interest":
{ Args: { "p_key": string,"p_kind": string,"p_note"?: string,"p_user_id": string }; Returns: string
                           },
"admin_sponsor_report":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "clicks": number,"slot": string,"sponsor_key": string,"views": number
            }[]
                           },
"admin_undo_project_elevation":
{ Args: { "p_project": string }; Returns: Json
                           },
"adopt_verified_email_as_contact":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"agent_contact":
{ Args: { "p_id": string }; Returns: string
                           },
"agent_listings":
{ Args: { "p_id": string }; Returns: Json
                           },
"answer_interest_notice":
{ Args: { "p_answer": string,"p_key": string,"p_kind": string }; Returns: undefined
                           },
"apply_featured_dates":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"arm_crm_retry":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"arm_match_emails":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"arm_media_sweep":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"assert_open_listing_room":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"assert_project_draft_room":
{ Args: { "p_builder": string }; Returns: undefined
                           },
"audit_actor_role":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"audit_record":
{ Args: { "action_name": string,"actor": string,"actor_kind": string,"change": Json,"entity_key": string,"entity_kind": string,"ip_digest": string,"request_key": string }; Returns: undefined
                           },
"audit_request_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"audit_write":
{ Args: { "action_name": string,"change": Json,"entity_key": string,"entity_kind": string }; Returns: undefined
                           },
"blog_block_is_valid":
{ Args: { "block": Json }; Returns: boolean
                           },
"blog_body_is_valid":
{ Args: { "blocks": Json }; Returns: boolean
                           },
"blog_body_text":
{ Args: { "blocks": Json }; Returns: string
                           },
"blog_read_minutes":
{ Args: { "blocks": Json }; Returns: number
                           },
"blog_search_text":
{ Args: { "blocks": Json,"post_excerpt": string,"post_tags": (string)[],"post_title": string }; Returns: string
                           },
"blog_tags_are_valid":
{ Args: { "post_tags": (string)[] }; Returns: boolean
                           },
"build_property_slug":
{ Args: { "locality": string,"title": string }; Returns: string
                           },
"builder_contact":
{ Args: { "p_id": string }; Returns: string
                           },
"builder_insights":
{ Args: { "p_from": string,"p_project"?: string,"p_to": string }; Returns: {
              "active_projects": number,"available_units": number,"brochures": number,"calls": number,"comparisons": number,"enquiries": number,"leads": number,"projects": number,"shortlists": number,"site_visits": number,"sold_units": number,"total_units": number,"views": number,"visitors": number,"whatsapp": number
            }[]
                           },
"builder_listings":
{ Args: { "p_id": string }; Returns: Json
                           },
"buyer_match_emails_answer":
{ Args: { "p_on": boolean }; Returns: string
                           },
"buyer_match_emails_no_email_shown":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"buyer_memory_answer":
{ Args: { "p_remember": boolean }; Returns: undefined
                           },
"buyer_memory_forget":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"buyer_memory_learn":
{ Args: { "p_areas"?: (string)[],"p_bedrooms"?: number,"p_budget_max"?: number,"p_budget_min"?: number,"p_city"?: string,"p_deal"?: string,"p_kinds"?: (string)[],"p_liked"?: (string)[],"p_liked_kinds"?: (string)[],"p_move_in"?: string,"p_note"?: string,"p_skipped"?: (string)[],"p_status"?: string }; Returns: boolean
                           },
"changed_columns":
{ Args: { "new_row": Json,"old_row": Json }; Returns: Json
                           },
"city_display_name":
{ Args: { "city": string }; Returns: string
                           },
"city_key":
{ Args: { "city": string }; Returns: string
                           },
"claim_crm_deliveries":
{ Args: { "p_limit"?: number,"p_submission"?: string }; Returns: {
              "attempt": number,"created_at": string,"data": Json,"email": string,"form_name": string,"integration_id": string,"mobile": string,"name": string,"project_id": string,"project_name": string,"project_slug": string,"source": string,"submission_id": string
            }[]
                           },
"close_listing":
{ Args: { "p_listing": string,"p_outcome": string }; Returns: {
              "id": string,"short_id": string,"status": string
            }[]
                           },
"current_builder_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"delete_my_ai_problem_reports":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"delete_stale_project_drafts":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"disarm_crm_retry":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"disarm_match_emails":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"disarm_media_sweep":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"explore_builder":
{ Args: { "p_builder": string }; Returns: Json
                           },
"explore_city":
{ Args: { "p_city": string }; Returns: Json
                           },
"explore_floors":
{ Args: { "p_project": string }; Returns: Json
                           },
"explore_projects":
{ Args: { "p_builder": string,"p_city": string }; Returns: Json
                           },
"finalize_listing_media":
{ Args: { "p_bytes": number,"p_height": number,"p_listing": string,"p_mime": string,"p_owner": string,"p_path": string,"p_width": number }; Returns: string
                           },
"guest_search_properties":
{ Args: { "p_bhk"?: number,"p_city"?: string,"p_east"?: number,"p_label"?: string,"p_lat"?: number,"p_limit"?: number,"p_listing_type"?: string,"p_lng"?: number,"p_locality"?: string,"p_max_price"?: number,"p_min_price"?: number,"p_north"?: number,"p_property_type"?: string,"p_q"?: string,"p_radius_km"?: number,"p_sort"?: string,"p_south"?: number,"p_west"?: number }; Returns: {
              "area_sqft": number,"bathrooms": number,"bhk": number,"city": string,"cover_alt": string,"cover_path": string,"distance_km": number,"featured": boolean,"furnishing": string,"id": string,"label": string,"latitude": number,"listing_type": string,"locality": string,"longitude": number,"price": number,"property_type": string,"published_at": string,"short_id": string,"slug": string,"state": string,"title": string,"total_count": number
            }[]
                           },
"has_role":
{ Args: { "target_role": Database["public"]['Enums']["app_role"],"target_user": string }; Returns: boolean
                           },
"has_verified_email":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"has_verified_phone":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"home_developers":
{ Args: { "p_city"?: string }; Returns: Json
                           },
"home_projects":
{ Args: { "p_city"?: string,"p_kind": string }; Returns: Json
                           },
"home_properties":
{ Args: { "p_city"?: string,"p_kind": string }; Returns: {
              "area_sqft": number,"bathrooms": number,"bhk": number,"city": string,"cover_alt": string,"cover_path": string,"distance_km": number,"featured": boolean,"furnishing": string,"id": string,"label": string,"latitude": number,"listing_type": string,"locality": string,"longitude": number,"price": number,"property_type": string,"published_at": string,"short_id": string,"slug": string,"state": string,"title": string,"total_count": number
            }[]
                           },
"hook_before_user_created":
{ Args: { "event": Json }; Returns: Json
                           },
"interest_enquired_at":
{ Args: { "p_project_id": string,"p_property_id": string,"p_user_id": string }; Returns: string
                           },
"interest_target":
{ Args: { "p_key": string,"p_kind": string,"p_live": boolean }; Returns: {
              "project_id": string,"property_id": string
            }[]
                           },
"interest_target_builder":
{ Args: { "p_project_id": string,"p_property_id": string }; Returns: string
                           },
"is_reserved_admin_email":
{ Args: { "candidate": string }; Returns: boolean
                           },
"is_super_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"json_compact_bytes":
{ Args: { "p_value": Json }; Returns: number
                           },
"lead_inbox_check_fields":
{ Args: { "p_campaign": string,"p_email": string,"p_kind": string,"p_message": string,"p_name": string,"p_phone": string,"p_visit_date": string }; Returns: undefined
                           },
"listed_cities":
{ Args: Record<PropertyKey, never>; Returns: {
              "key": string,"listing_count": number,"name": string
            }[]
                           },
"listing_is_editable":
{ Args: { "target_property": string }; Returns: boolean
                           },
"listing_is_public":
{ Args: { "target_property": string }; Returns: boolean
                           },
"listing_label":
{ Args: { "is_featured": boolean,"listing_kind": string,"listing_price": number }; Returns: string
                           },
"live_builder_projects":
{ Args: { "p_builder": string,"p_limit"?: number }; Returns: Json
                           },
"live_locality_names":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"live_project_list":
{ Args: { "p_city"?: string,"p_limit"?: number,"p_market"?: string }; Returns: Json
                           },
"mask_contact_text":
{ Args: { "p_text": string }; Returns: string
                           },
"match_email_recipients":
{ Args: { "p_after"?: string,"p_limit"?: number }; Returns: {
              "areas": (string)[],"bedrooms": number,"budget_max": number,"budget_min": number,"city": string,"deal": string,"email": string,"kinds": (string)[],"leave_out": (string)[],"since": string,"status": string,"user_id": string
            }[]
                           },
"match_emails_sent":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"match_emails_stop":
{ Args: { "p_user_id": string }; Returns: boolean
                           },
"moderate_listing":
{ Args: { "p_action": string,"p_featured_from"?: string,"p_featured_until"?: string,"p_listing": string,"p_reason"?: string }; Returns: {
              "featured": boolean,"id": string,"short_id": string,"status": string
            }[]
                           },
"moderate_project":
{ Args: { "p_action": string,"p_featured_from"?: string,"p_featured_until"?: string,"p_project": string,"p_reason"?: string }; Returns: {
              "featured": boolean,"id": string,"moderation": string,"published": boolean,"slug": string
            }[]
                           },
"my_ai_blocked":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"my_builder":
{ Args: Record<PropertyKey, never>; Returns: {
              "active": boolean,
"contact_person": string | null,
"created_at": string,
"description": string | null,
"email": string,
"established_year": number | null,
"id": string,
"invited_at": string | null,
"kind": string,
"logo_path": string | null,
"logo_url": string | null,
"name": string,
"onboarded_at": string | null,
"phone": string | null,
"projects_delivered": number | null,
"tagline": string | null,
"updated_at": string,
"user_id": string | null,
"website": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "builders"
        isOneToOne: false
        isSetofReturn: true
      } },
"my_builder_feedback":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"id": string,"message": string,"reviewed_at": string
            }[]
                           },
"my_interest_shares":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"id": string,"live": boolean,"target_key": string,"target_kind": string,"target_name": string,"target_slug": string
            }[]
                           },
"my_project_leads":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"id": string,"kind": string,"message": string,"project_name": string,"project_slug": string,"status": string,"visit_date": string
            }[]
                           },
"my_projects":
{ Args: Record<PropertyKey, never>; Returns: {
              "address": string | null,
"advantages": (string)[],
"amenities": (string)[],
"area_max_sqft": number | null,
"area_min_sqft": number | null,
"bhk_options": (number)[],
"brochure_path": string | null,
"builder_id": string,
"city": string,
"contact_phone": string | null,
"created_at": string,
"description": string | null,
"elevation": Json | null,
"elevation_previous": Json | null,
"elevations": (string)[],
"extra_fields": NonNullable<Json>,
"featured": boolean,
"featured_from": string | null,
"featured_until": string | null,
"floor_count": number | null,
"floor_plans": (string)[],
"form_id": string | null,
"id": string,
"images": (string)[],
"land_area_acres": number | null,
"latitude": number | null,
"locality": string,
"location": unknown,
"longitude": number | null,
"maintenance_per_month": number | null,
"moderated_at": string | null,
"moderated_by": string | null,
"moderation": string,
"name": string,
"nearby": (string)[],
"offer_type": string | null,
"plot_images": (string)[],
"plot_status": string | null,
"possession_date": string | null,
"price": number | null,
"price_type": string | null,
"project_status": string | null,
"project_type": string | null,
"property_type": string | null,
"published": boolean,
"rejection_reason": string | null,
"rera_applicable": boolean,
"rera_applied_on": string | null,
"rera_not_applicable_reason": string | null,
"rera_number": string | null,
"rera_number_added_at": string | null,
"rera_status": string,
"sale_type": string | null,
"security_deposit": number | null,
"seo_description": string | null,
"seo_title": string | null,
"slug": string,
"specifications": string | null,
"total_units": number | null,
"tower_count": number | null,
"updated_at": string,
"videos": (string)[],
"villa_type": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "projects"
        isOneToOne: false
        isSetofReturn: true
      } },
"my_properties":
{ Args: Record<PropertyKey, never>; Returns: {
              "address": string | null,
"amenities": (string)[],
"area_sqft": number | null,
"available_from": string | null,
"bathrooms": number | null,
"bhk": number | null,
"city": string | null,
"closed_at": string | null,
"created_at": string,
"description": string | null,
"featured": boolean,
"featured_from": string | null,
"featured_until": string | null,
"furnishing": string | null,
"id": string,
"listing_type": string | null,
"locality": string | null,
"location": unknown,
"moderated_at": string | null,
"moderated_by": string | null,
"owner_id": string,
"pincode": string | null,
"price": number | null,
"property_type": string | null,
"public_location": unknown,
"published_at": string | null,
"rejection_reason": string | null,
"search_vector": unknown,
"short_id": string,
"slug": string,
"state": string | null,
"status": string,
"submitted_at": string | null,
"title": string | null,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "properties"
        isOneToOne: false
        isSetofReturn: true
      } },
"next_interest_notice":
{ Args: { "p_skip"?: (string)[] }; Returns: {
              "key": string,"kind": string,"name": string,"poster": string
            }[]
                           },
"normalise_phone":
{ Args: { "raw_phone": string }; Returns: string
                           },
"orphan_ai_upload_files":
{ Args: { "p_limit"?: number,"p_older_than_hours"?: number }; Returns: {
              "name": string
            }[]
                           },
"orphan_blog_files":
{ Args: { "p_limit"?: number,"p_older_than_hours"?: number }; Returns: {
              "name": string
            }[]
                           },
"orphan_listing_photos":
{ Args: { "p_limit"?: number,"p_older_than_hours"?: number }; Returns: {
              "name": string
            }[]
                           },
"orphan_project_files":
{ Args: { "p_limit"?: number,"p_older_than_hours"?: number }; Returns: {
              "name": string
            }[]
                           },
"owns_property":
{ Args: { "target_property": string }; Returns: boolean
                           },
"poster_mail_address":
{ Args: { "p_owner": string }; Returns: string
                           },
"project_form_gaps":
{ Args: { "p_row": Json }; Returns: (string)[]
                           },
"project_is_live":
{ Args: { "target_project": string }; Returns: boolean
                           },
"project_is_mine":
{ Args: { "target_project": string }; Returns: boolean
                           },
"public_agents":
{ Args: { "p_id"?: string,"p_limit"?: number }; Returns: Json
                           },
"public_builders":
{ Args: { "p_id": string }; Returns: Json
                           },
"public_project":
{ Args: { "p_slug": string }; Returns: Json
                           },
"public_project_form":
{ Args: { "p_project_slug": string }; Returns: {
              "button_text": string,"fields": Json,"kind": string,"name": string,"placement": string,"project_id": string,"slug": string,"success_message": string
            }[]
                           },
"public_project_id":
{ Args: { "project_slug": string }; Returns: string
                           },
"public_property":
{ Args: { "p_short_id": string }; Returns: Json
                           },
"purge_ai_problem_reports":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"rate_limit_hit":
{ Args: { "limit_scope": string,"limit_subject": string,"max_hits": number,"window_seconds": number }; Returns: {
              "allowed": boolean,"retry_after": number
            }[]
                           },
"record_ad_lead":
{ Args: { "p_campaign"?: string,"p_email"?: string,"p_form_id"?: string,"p_is_test"?: boolean,"p_lead_id": string,"p_message"?: string,"p_name"?: string,"p_phone"?: string,"p_platform": string }; Returns: string
                           },
"record_builder_research_read":
{ Args: { "p_builder": string,"p_kind": string,"p_ok": boolean,"p_problem"?: string,"p_url": string }; Returns: undefined
                           },
"record_crm_delivery":
{ Args: { "p_attempt": number,"p_http_status"?: number,"p_integration_name": string,"p_lead_id"?: string,"p_next_retry"?: string,"p_ok": boolean,"p_snippet"?: string,"p_submission": string }; Returns: string
                           },
"record_form_submission":
{ Args: { "p_data"?: Json,"p_email"?: string,"p_files"?: Json,"p_form_slug": string,"p_idempotency_key"?: string,"p_mobile"?: string,"p_name"?: string,"p_project_slug"?: string,"p_source"?: string,"p_visitor_hash": string }; Returns: string
                           },
"record_interest":
{ Args: { "p_items": Json,"p_user_id": string }; Returns: number
                           },
"record_places_call":
{ Args: { "p_api": string,"p_caller": string,"p_outcome": string }; Returns: undefined
                           },
"record_sponsor_event":
{ Args: { "p_key": string,"p_kind": string,"p_slot": string,"p_visitor_hash": string }; Returns: boolean
                           },
"reorder_faqs":
{ Args: { "p_category": string,"p_ids": (string)[] }; Returns: number
                           },
"report_ai_problem":
{ Args: { "p_chat_id": string,"p_filled": Json,"p_messages": Json,"p_project_id"?: string }; Returns: string
                           },
"reserved_admin_emails":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"review_rera_number":
{ Args: { "p_action": string,"p_project": string }; Returns: string
                           },
"run_retention":
{ Args: { "p_batch"?: number,"p_max_batches"?: number }; Returns: Json
                           },
"save_builder_research_links":
{ Args: { "p_builder": string,"p_links": Json }; Returns: {
              "builder_id": string,
"created_at": string,
"position": number,
"topic": string,
"updated_at": string,
"url": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "builder_research_links"
        isOneToOne: false
        isSetofReturn: true
      } },
"save_crm_integration":
{ Args: { "p_integration"?: string,"p_secrets"?: Json,"p_values": Json }; Returns: string
                           },
"save_project_price_trends":
{ Args: { "p_project": string,"p_rows": Json }; Returns: number
                           },
"search_blog_posts":
{ Args: { "p_category"?: string,"p_limit"?: number,"p_offset"?: number,"p_query"?: string,"p_tag"?: string }; Returns: {
              "author_name": string,"category_id": string,"category_name": string,"category_slug": string,"cover_alt": string,"cover_path": string,"excerpt": string,"id": string,"published_at": string,"read_minutes": number,"slug": string,"snippet": string,"tags": (string)[],"title": string,"total_count": number
            }[]
                           },
"search_faqs":
{ Args: { "p_category"?: string,"p_limit"?: number,"p_query"?: string }; Returns: {
              "answer": string,"category_id": string,"category_name": string,"category_slug": string,"id": string,"question": string,"rank": number,"sort_order": number,"updated_at": string
            }[]
                           },
"search_job_postings":
{ Args: { "p_department"?: string,"p_limit"?: number,"p_location"?: string,"p_offset"?: number,"p_query"?: string,"p_type"?: string,"p_work_mode"?: string }; Returns: {
              "closes_at": string,"department_id": string,"department_name": string,"department_slug": string,"employment_type": string,"experience": string,"id": string,"location": string,"posted_at": string,"salary_note": string,"slug": string,"snippet": string,"summary": string,"title": string,"total_count": number,"work_mode": string
            }[]
                           },
"search_properties":
{ Args: { "p_bhk"?: number,"p_city"?: string,"p_east"?: number,"p_label"?: string,"p_lat"?: number,"p_limit"?: number,"p_listing_type"?: string,"p_lng"?: number,"p_locality"?: string,"p_max_price"?: number,"p_min_price"?: number,"p_north"?: number,"p_property_type"?: string,"p_q"?: string,"p_radius_km"?: number,"p_sort"?: string,"p_south"?: number,"p_west"?: number }; Returns: {
              "area_sqft": number,"bathrooms": number,"bhk": number,"city": string,"cover_alt": string,"cover_path": string,"distance_km": number,"featured": boolean,"furnishing": string,"id": string,"label": string,"latitude": number,"listing_type": string,"locality": string,"longitude": number,"price": number,"property_type": string,"published_at": string,"short_id": string,"slug": string,"state": string,"title": string,"total_count": number
            }[]
                           },
"set_builder_contact":
{ Args: { "p_on": boolean }; Returns: boolean
                           },
"set_contact_email":
{ Args: { "p_email": string }; Returns: string
                           },
"set_listing_location":
{ Args: { "p_lat": number,"p_lng": number,"p_property_id": string }; Returns: string
                           },
"sitemap_entries":
{ Args: { "p_kind": string,"p_limit"?: number,"p_offset"?: number }; Returns: {
              "short_id": string,"slug": string,"updated_at": string
            }[]
                           },
"slugify":
{ Args: { "input": string }; Returns: string
                           },
"storage_ai_upload_path_ok":
{ Args: { "object_name": string }; Returns: boolean
                           },
"storage_builder_logo_path_ok":
{ Args: { "object_name": string }; Returns: boolean
                           },
"storage_listing_path_ok":
{ Args: { "object_name": string }; Returns: boolean
                           },
"storage_project_path_ok":
{ Args: { "object_name": string }; Returns: boolean
                           },
"submit_builder_feedback":
{ Args: { "p_message": string }; Returns: string
                           },
"submit_enquiry":
{ Args: { "p_email"?: string,"p_message"?: string,"p_name": string,"p_phone": string,"p_short_id": string,"p_user_id": string }; Returns: string
                           },
"submit_listing":
{ Args: { "p_listing": string }; Returns: string
                           },
"submit_project":
{ Args: { "p_project": string }; Returns: string
                           },
"submit_project_lead":
{ Args: { "p_email"?: string,"p_kind": string,"p_message"?: string,"p_name": string,"p_phone": string,"p_slug": string,"p_user_id"?: string,"p_visit_date"?: string,"p_visitor_hash": string }; Returns: string
                           },
"track_project_event":
{ Args: { "p_event_type": string,"p_slug": string,"p_visitor_hash": string }; Returns: boolean
                           }
          }
          Enums: {
            "app_role": "super_admin"|"agent"|"builder"|"customer"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "app_role": ["super_admin", "agent", "builder", "customer"]
          }
        }
} as const
