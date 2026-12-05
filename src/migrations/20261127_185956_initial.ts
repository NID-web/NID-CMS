import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_content_sections_type" AS ENUM('SPECIFIC', 'STRUCTURED');
  CREATE TYPE "public"."enum_content_sections_structured_content_type" AS ENUM('static', 'programme', 'person', 'campus', 'news', 'event', 'workshop', 'notification', 'student_work', 'research_center', 'student_award', 'library_resource', 'job', 'regulatory_document', 'faq', 'collaboration', 'discipline', 'academic_faculty', 'convocation', 'event_theme', 'service_centre', 'lab_and_facilities');
  CREATE TYPE "public"."enum_content_sections_structured_mode" AS ENUM('CURATED', 'DYNAMIC');
  CREATE TYPE "public"."enum_content_contacts_type" AS ENUM('EMAIL', 'PHONE');
  CREATE TYPE "public"."enum_content_content_type" AS ENUM('static', 'programme', 'person', 'campus', 'news', 'event', 'workshop', 'notification', 'student_work', 'research_center', 'student_award', 'library_resource', 'job', 'regulatory_document', 'faq', 'collaboration', 'discipline', 'academic_faculty', 'convocation', 'event_theme', 'service_centre', 'lab_and_facilities');
  CREATE TYPE "public"."enum_content_template" AS ENUM('1', '2');
  CREATE TYPE "public"."enum_content_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__content_v_version_sections_type" AS ENUM('SPECIFIC', 'STRUCTURED');
  CREATE TYPE "public"."enum__content_v_version_sections_structured_content_type" AS ENUM('static', 'programme', 'person', 'campus', 'news', 'event', 'workshop', 'notification', 'student_work', 'research_center', 'student_award', 'library_resource', 'job', 'regulatory_document', 'faq', 'collaboration', 'discipline', 'academic_faculty', 'convocation', 'event_theme', 'service_centre', 'lab_and_facilities');
  CREATE TYPE "public"."enum__content_v_version_sections_structured_mode" AS ENUM('CURATED', 'DYNAMIC');
  CREATE TYPE "public"."enum__content_v_version_contacts_type" AS ENUM('EMAIL', 'PHONE');
  CREATE TYPE "public"."enum__content_v_version_content_type" AS ENUM('static', 'programme', 'person', 'campus', 'news', 'event', 'workshop', 'notification', 'student_work', 'research_center', 'student_award', 'library_resource', 'job', 'regulatory_document', 'faq', 'collaboration', 'discipline', 'academic_faculty', 'convocation', 'event_theme', 'service_centre', 'lab_and_facilities');
  CREATE TYPE "public"."enum__content_v_version_template" AS ENUM('1', '2');
  CREATE TYPE "public"."enum__content_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_contact_details_type" AS ENUM('EMAIL', 'PHONE');
  CREATE TYPE "public"."enum_site_settings_value_type" AS ENUM('STRING', 'NUMBER', 'BOOLEAN', 'JSON');
  CREATE TYPE "public"."enum_users_role" AS ENUM('editor', 'publisher', 'admin');
  CREATE TABLE "content_blocks_text" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"legacy_id" numeric,
  	"body" jsonb,
  	"block_name" varchar
  );
  
  CREATE TABLE "content_blocks_image" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"legacy_id" numeric,
  	"media_id" integer,
  	"block_name" varchar
  );
  
  CREATE TABLE "content_blocks_video" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"legacy_id" numeric,
  	"media_id" integer,
  	"url" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "content_blocks_reference" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"legacy_id" numeric,
  	"item_id" integer,
  	"block_name" varchar
  );
  
  CREATE TABLE "content_blocks_link" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"legacy_id" numeric,
  	"label" varchar,
  	"url" varchar,
  	"media_id" integer,
  	"item_id" integer,
  	"block_name" varchar
  );
  
  CREATE TABLE "content_sections" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"legacy_id" numeric,
  	"title" varchar,
  	"type" "enum_content_sections_type" DEFAULT 'SPECIFIC',
  	"structured_content_type" "enum_content_sections_structured_content_type",
  	"structured_mode" "enum_content_sections_structured_mode" DEFAULT 'CURATED',
  	"dynamic_featured_only" boolean,
  	"dynamic_limit" numeric DEFAULT 12
  );
  
  CREATE TABLE "content_contacts" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"type" "enum_content_contacts_type" DEFAULT 'EMAIL',
  	"value" varchar,
  	"person_name" varchar
  );
  
  CREATE TABLE "content_detail_event_schedules" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"campus_id" integer,
  	"venue" varchar,
  	"start_date" varchar,
  	"end_date" varchar
  );
  
  CREATE TABLE "content" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"content_type" "enum_content_content_type" DEFAULT 'static',
  	"template" "enum_content_template",
  	"title" varchar,
  	"slug" varchar,
  	"hero_text" varchar,
  	"thumbnail_id" integer,
  	"published_at" timestamp(3) with time zone,
  	"order_index" numeric DEFAULT 0,
  	"is_featured" boolean DEFAULT false,
  	"detail_campus_address" varchar,
  	"detail_campus_map_embed_url" varchar,
  	"detail_campus_hostel_capacity" numeric,
  	"detail_campus_campus_size" varchar,
  	"detail_campus_established_year" numeric,
  	"detail_person_designation" varchar,
  	"detail_person_department" varchar,
  	"detail_person_bio" varchar,
  	"detail_person_email" varchar,
  	"detail_person_phone" varchar,
  	"detail_person_batch_year" numeric,
  	"detail_person_current_role" varchar,
  	"detail_discipline_seats" varchar,
  	"detail_discipline_short_name" varchar,
  	"detail_discipline_student_work_description" varchar,
  	"detail_discipline_faculty_id" integer,
  	"detail_student_work_programme_id" numeric,
  	"detail_student_work_discipline_content_item_id_id" integer,
  	"detail_student_work_student_name" varchar,
  	"detail_student_award_award_name" varchar,
  	"detail_student_award_award_year" numeric,
  	"detail_student_award_recipient_id" integer,
  	"detail_event_registration_link" varchar,
  	"detail_event_live_stream_link" varchar,
  	"detail_news_body" varchar,
  	"detail_programme_programme_type" varchar,
  	"detail_programme_duration" varchar,
  	"detail_programme_eligibility" varchar,
  	"detail_programme_curriculum_overview" varchar,
  	"detail_programme_partner_institution" varchar,
  	"detail_programme_collaboration_country" varchar,
  	"detail_research_center_about" varchar,
  	"detail_collaboration_partner_name" varchar,
  	"detail_collaboration_partner_type" varchar,
  	"detail_collaboration_country" varchar,
  	"detail_collaboration_collaboration_type" varchar,
  	"detail_collaboration_start_date" varchar,
  	"detail_collaboration_end_date" varchar,
  	"detail_collaboration_description" varchar,
  	"detail_collaboration_logo_media_id" varchar,
  	"detail_collaboration_website_url" varchar,
  	"detail_academic_faculty_email" varchar,
  	"detail_academic_faculty_short_name" varchar,
  	"detail_workshop_call_for_proposal_open_date" varchar,
  	"detail_workshop_abstract_submission_date" varchar,
  	"detail_workshop_selection_announcement_date" varchar,
  	"detail_workshop_symposium_start_date" varchar,
  	"detail_workshop_symposium_end_date" varchar,
  	"detail_workshop_apply_link" varchar,
  	"detail_notification_notification_type" varchar,
  	"detail_notification_priority" varchar,
  	"detail_library_resource_resource_type" varchar,
  	"detail_library_resource_access_type" varchar,
  	"detail_library_resource_publisher" varchar,
  	"detail_library_resource_external_link" varchar,
  	"detail_job_position_title" varchar,
  	"detail_job_department" varchar,
  	"detail_job_campus_content_item_id_id" integer,
  	"detail_job_application_deadline" varchar,
  	"detail_job_application_link" varchar,
  	"detail_regulatory_document_document_category" varchar,
  	"detail_regulatory_document_issuing_authority" varchar,
  	"detail_regulatory_document_reference_number" varchar,
  	"detail_faq_question" varchar,
  	"detail_faq_answer" varchar,
  	"detail_convocation_convocation_number" varchar,
  	"detail_convocation_convocation_date" varchar,
  	"detail_convocation_convocation_time" varchar,
  	"detail_convocation_message" varchar,
  	"detail_event_theme_description" varchar,
  	"detail_event_theme_colour1" varchar,
  	"detail_event_theme_colour2" varchar,
  	"detail_event_theme_colour3" varchar,
  	"detail_event_theme_colour4" varchar,
  	"detail_event_theme_colour5" varchar,
  	"detail_event_theme_motif1" varchar,
  	"detail_event_theme_motif2" varchar,
  	"detail_event_theme_motif3" varchar,
  	"has_detail" boolean DEFAULT true,
  	"detail_extra" jsonb,
  	"seo_meta_title" varchar,
  	"seo_meta_description" varchar,
  	"seo_keywords" varchar,
  	"seo_canonical_url" varchar,
  	"seo_og_title" varchar,
  	"seo_og_description" varchar,
  	"seo_og_image_id" integer,
  	"seo_is_indexed" boolean DEFAULT true,
  	"seo_is_followed" boolean DEFAULT true,
  	"legacy_id" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"_status" "enum_content_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "content_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"media_id" integer,
  	"terms_id" integer,
  	"content_id" integer
  );
  
  CREATE TABLE "_content_v_blocks_text" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"legacy_id" numeric,
  	"body" jsonb,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_content_v_blocks_image" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"legacy_id" numeric,
  	"media_id" integer,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_content_v_blocks_video" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"legacy_id" numeric,
  	"media_id" integer,
  	"url" varchar,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_content_v_blocks_reference" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"legacy_id" numeric,
  	"item_id" integer,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_content_v_blocks_link" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"legacy_id" numeric,
  	"label" varchar,
  	"url" varchar,
  	"media_id" integer,
  	"item_id" integer,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_content_v_version_sections" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"legacy_id" numeric,
  	"title" varchar,
  	"type" "enum__content_v_version_sections_type" DEFAULT 'SPECIFIC',
  	"structured_content_type" "enum__content_v_version_sections_structured_content_type",
  	"structured_mode" "enum__content_v_version_sections_structured_mode" DEFAULT 'CURATED',
  	"dynamic_featured_only" boolean,
  	"dynamic_limit" numeric DEFAULT 12,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_content_v_version_contacts" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"type" "enum__content_v_version_contacts_type" DEFAULT 'EMAIL',
  	"value" varchar,
  	"person_name" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_content_v_version_detail_event_schedules" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"campus_id" integer,
  	"venue" varchar,
  	"start_date" varchar,
  	"end_date" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_content_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_content_type" "enum__content_v_version_content_type" DEFAULT 'static',
  	"version_template" "enum__content_v_version_template",
  	"version_title" varchar,
  	"version_slug" varchar,
  	"version_hero_text" varchar,
  	"version_thumbnail_id" integer,
  	"version_published_at" timestamp(3) with time zone,
  	"version_order_index" numeric DEFAULT 0,
  	"version_is_featured" boolean DEFAULT false,
  	"version_detail_campus_address" varchar,
  	"version_detail_campus_map_embed_url" varchar,
  	"version_detail_campus_hostel_capacity" numeric,
  	"version_detail_campus_campus_size" varchar,
  	"version_detail_campus_established_year" numeric,
  	"version_detail_person_designation" varchar,
  	"version_detail_person_department" varchar,
  	"version_detail_person_bio" varchar,
  	"version_detail_person_email" varchar,
  	"version_detail_person_phone" varchar,
  	"version_detail_person_batch_year" numeric,
  	"version_detail_person_current_role" varchar,
  	"version_detail_discipline_seats" varchar,
  	"version_detail_discipline_short_name" varchar,
  	"version_detail_discipline_student_work_description" varchar,
  	"version_detail_discipline_faculty_id" integer,
  	"version_detail_student_work_programme_id" numeric,
  	"version_detail_student_work_discipline_content_item_id_id" integer,
  	"version_detail_student_work_student_name" varchar,
  	"version_detail_student_award_award_name" varchar,
  	"version_detail_student_award_award_year" numeric,
  	"version_detail_student_award_recipient_id" integer,
  	"version_detail_event_registration_link" varchar,
  	"version_detail_event_live_stream_link" varchar,
  	"version_detail_news_body" varchar,
  	"version_detail_programme_programme_type" varchar,
  	"version_detail_programme_duration" varchar,
  	"version_detail_programme_eligibility" varchar,
  	"version_detail_programme_curriculum_overview" varchar,
  	"version_detail_programme_partner_institution" varchar,
  	"version_detail_programme_collaboration_country" varchar,
  	"version_detail_research_center_about" varchar,
  	"version_detail_collaboration_partner_name" varchar,
  	"version_detail_collaboration_partner_type" varchar,
  	"version_detail_collaboration_country" varchar,
  	"version_detail_collaboration_collaboration_type" varchar,
  	"version_detail_collaboration_start_date" varchar,
  	"version_detail_collaboration_end_date" varchar,
  	"version_detail_collaboration_description" varchar,
  	"version_detail_collaboration_logo_media_id" varchar,
  	"version_detail_collaboration_website_url" varchar,
  	"version_detail_academic_faculty_email" varchar,
  	"version_detail_academic_faculty_short_name" varchar,
  	"version_detail_workshop_call_for_proposal_open_date" varchar,
  	"version_detail_workshop_abstract_submission_date" varchar,
  	"version_detail_workshop_selection_announcement_date" varchar,
  	"version_detail_workshop_symposium_start_date" varchar,
  	"version_detail_workshop_symposium_end_date" varchar,
  	"version_detail_workshop_apply_link" varchar,
  	"version_detail_notification_notification_type" varchar,
  	"version_detail_notification_priority" varchar,
  	"version_detail_library_resource_resource_type" varchar,
  	"version_detail_library_resource_access_type" varchar,
  	"version_detail_library_resource_publisher" varchar,
  	"version_detail_library_resource_external_link" varchar,
  	"version_detail_job_position_title" varchar,
  	"version_detail_job_department" varchar,
  	"version_detail_job_campus_content_item_id_id" integer,
  	"version_detail_job_application_deadline" varchar,
  	"version_detail_job_application_link" varchar,
  	"version_detail_regulatory_document_document_category" varchar,
  	"version_detail_regulatory_document_issuing_authority" varchar,
  	"version_detail_regulatory_document_reference_number" varchar,
  	"version_detail_faq_question" varchar,
  	"version_detail_faq_answer" varchar,
  	"version_detail_convocation_convocation_number" varchar,
  	"version_detail_convocation_convocation_date" varchar,
  	"version_detail_convocation_convocation_time" varchar,
  	"version_detail_convocation_message" varchar,
  	"version_detail_event_theme_description" varchar,
  	"version_detail_event_theme_colour1" varchar,
  	"version_detail_event_theme_colour2" varchar,
  	"version_detail_event_theme_colour3" varchar,
  	"version_detail_event_theme_colour4" varchar,
  	"version_detail_event_theme_colour5" varchar,
  	"version_detail_event_theme_motif1" varchar,
  	"version_detail_event_theme_motif2" varchar,
  	"version_detail_event_theme_motif3" varchar,
  	"version_has_detail" boolean DEFAULT true,
  	"version_detail_extra" jsonb,
  	"version_seo_meta_title" varchar,
  	"version_seo_meta_description" varchar,
  	"version_seo_keywords" varchar,
  	"version_seo_canonical_url" varchar,
  	"version_seo_og_title" varchar,
  	"version_seo_og_description" varchar,
  	"version_seo_og_image_id" integer,
  	"version_seo_is_indexed" boolean DEFAULT true,
  	"version_seo_is_followed" boolean DEFAULT true,
  	"version_legacy_id" numeric,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version__status" "enum__content_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean
  );
  
  CREATE TABLE "_content_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"media_id" integer,
  	"terms_id" integer,
  	"content_id" integer
  );
  
  CREATE TABLE "media" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"alt" varchar,
  	"caption" varchar,
  	"credit" varchar,
  	"title" varchar,
  	"legacy_id" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"url" varchar,
  	"thumbnail_u_r_l" varchar,
  	"filename" varchar,
  	"mime_type" varchar,
  	"filesize" numeric,
  	"width" numeric,
  	"height" numeric,
  	"focal_x" numeric,
  	"focal_y" numeric,
  	"sizes_thumb_url" varchar,
  	"sizes_thumb_width" numeric,
  	"sizes_thumb_height" numeric,
  	"sizes_thumb_mime_type" varchar,
  	"sizes_thumb_filesize" numeric,
  	"sizes_thumb_filename" varchar,
  	"sizes_medium_url" varchar,
  	"sizes_medium_width" numeric,
  	"sizes_medium_height" numeric,
  	"sizes_medium_mime_type" varchar,
  	"sizes_medium_filesize" numeric,
  	"sizes_medium_filename" varchar,
  	"sizes_large_url" varchar,
  	"sizes_large_width" numeric,
  	"sizes_large_height" numeric,
  	"sizes_large_mime_type" varchar,
  	"sizes_large_filesize" numeric,
  	"sizes_large_filename" varchar
  );
  
  CREATE TABLE "taxonomies" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"name" varchar NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "terms" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"taxonomy_id" integer NOT NULL,
  	"slug" varchar NOT NULL,
  	"name" varchar NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "collaborators" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"slug" varchar NOT NULL,
  	"logo_id" integer,
  	"website_url" varchar,
  	"legacy_id" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "contact_details" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"label" varchar NOT NULL,
  	"type" "enum_contact_details_type" DEFAULT 'EMAIL' NOT NULL,
  	"value" varchar NOT NULL,
  	"order_index" numeric DEFAULT 0 NOT NULL,
  	"legacy_id" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "site_settings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"group" varchar,
  	"value_type" "enum_site_settings_value_type" DEFAULT 'STRING' NOT NULL,
  	"value" jsonb NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "themes" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"is_active" boolean DEFAULT false,
  	"description" varchar,
  	"colour1" varchar NOT NULL,
  	"colour2" varchar NOT NULL,
  	"colour3" varchar NOT NULL,
  	"colour4" varchar NOT NULL,
  	"colour5" varchar NOT NULL,
  	"motif1" varchar NOT NULL,
  	"motif2" varchar NOT NULL,
  	"motif3" varchar NOT NULL,
  	"legacy_id" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "users_sessions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"created_at" timestamp(3) with time zone,
  	"expires_at" timestamp(3) with time zone NOT NULL
  );
  
  CREATE TABLE "users" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"role" "enum_users_role" DEFAULT 'editor' NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"email" varchar NOT NULL,
  	"reset_password_token" varchar,
  	"reset_password_expiration" timestamp(3) with time zone,
  	"salt" varchar,
  	"hash" varchar,
  	"reset_password_requested_at" timestamp(3) with time zone,
  	"login_attempts" numeric DEFAULT 0,
  	"lock_until" timestamp(3) with time zone
  );
  
  CREATE TABLE "payload_kv" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"data" jsonb NOT NULL
  );
  
  CREATE TABLE "payload_locked_documents" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"global_slug" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload_locked_documents_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"content_id" integer,
  	"media_id" integer,
  	"taxonomies_id" integer,
  	"terms_id" integer,
  	"collaborators_id" integer,
  	"contact_details_id" integer,
  	"site_settings_id" integer,
  	"themes_id" integer,
  	"users_id" integer
  );
  
  CREATE TABLE "payload_preferences" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar,
  	"value" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload_preferences_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"users_id" integer
  );
  
  CREATE TABLE "payload_migrations" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"batch" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "navigation_header_children_grandchildren" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar NOT NULL,
  	"slug" varchar NOT NULL,
  	"legacy_id" numeric
  );
  
  CREATE TABLE "navigation_header_children" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar NOT NULL,
  	"slug" varchar NOT NULL,
  	"legacy_id" numeric
  );
  
  CREATE TABLE "navigation_header" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar NOT NULL,
  	"slug" varchar NOT NULL,
  	"legacy_id" numeric
  );
  
  CREATE TABLE "navigation_footer" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar NOT NULL,
  	"slug" varchar NOT NULL,
  	"legacy_id" numeric
  );
  
  CREATE TABLE "navigation" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "content_blocks_text" ADD CONSTRAINT "content_blocks_text_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."content"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "content_blocks_image" ADD CONSTRAINT "content_blocks_image_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "content_blocks_image" ADD CONSTRAINT "content_blocks_image_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."content"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "content_blocks_video" ADD CONSTRAINT "content_blocks_video_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "content_blocks_video" ADD CONSTRAINT "content_blocks_video_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."content"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "content_blocks_reference" ADD CONSTRAINT "content_blocks_reference_item_id_content_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."content"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "content_blocks_reference" ADD CONSTRAINT "content_blocks_reference_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."content"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "content_blocks_link" ADD CONSTRAINT "content_blocks_link_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "content_blocks_link" ADD CONSTRAINT "content_blocks_link_item_id_content_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."content"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "content_blocks_link" ADD CONSTRAINT "content_blocks_link_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."content"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "content_sections" ADD CONSTRAINT "content_sections_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."content"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "content_contacts" ADD CONSTRAINT "content_contacts_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."content"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "content_detail_event_schedules" ADD CONSTRAINT "content_detail_event_schedules_campus_id_content_id_fk" FOREIGN KEY ("campus_id") REFERENCES "public"."content"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "content_detail_event_schedules" ADD CONSTRAINT "content_detail_event_schedules_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."content"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "content" ADD CONSTRAINT "content_thumbnail_id_media_id_fk" FOREIGN KEY ("thumbnail_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "content" ADD CONSTRAINT "content_detail_discipline_faculty_id_content_id_fk" FOREIGN KEY ("detail_discipline_faculty_id") REFERENCES "public"."content"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "content" ADD CONSTRAINT "content_detail_student_award_recipient_id_content_id_fk" FOREIGN KEY ("detail_student_award_recipient_id") REFERENCES "public"."content"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "content" ADD CONSTRAINT "content_detail_job_campus_content_item_id_id_content_id_fk" FOREIGN KEY ("detail_job_campus_content_item_id_id") REFERENCES "public"."content"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "content" ADD CONSTRAINT "content_seo_og_image_id_media_id_fk" FOREIGN KEY ("seo_og_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "content" ADD CONSTRAINT "content_detail_student_work_discipline_content_item_64b5713b_fk" FOREIGN KEY ("detail_student_work_discipline_content_item_id_id") REFERENCES "public"."content"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "content_rels" ADD CONSTRAINT "content_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."content"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "content_rels" ADD CONSTRAINT "content_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "content_rels" ADD CONSTRAINT "content_rels_terms_fk" FOREIGN KEY ("terms_id") REFERENCES "public"."terms"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "content_rels" ADD CONSTRAINT "content_rels_content_fk" FOREIGN KEY ("content_id") REFERENCES "public"."content"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_content_v_blocks_text" ADD CONSTRAINT "_content_v_blocks_text_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_content_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_content_v_blocks_image" ADD CONSTRAINT "_content_v_blocks_image_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_content_v_blocks_image" ADD CONSTRAINT "_content_v_blocks_image_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_content_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_content_v_blocks_video" ADD CONSTRAINT "_content_v_blocks_video_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_content_v_blocks_video" ADD CONSTRAINT "_content_v_blocks_video_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_content_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_content_v_blocks_reference" ADD CONSTRAINT "_content_v_blocks_reference_item_id_content_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."content"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_content_v_blocks_reference" ADD CONSTRAINT "_content_v_blocks_reference_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_content_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_content_v_blocks_link" ADD CONSTRAINT "_content_v_blocks_link_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_content_v_blocks_link" ADD CONSTRAINT "_content_v_blocks_link_item_id_content_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."content"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_content_v_blocks_link" ADD CONSTRAINT "_content_v_blocks_link_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_content_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_content_v_version_sections" ADD CONSTRAINT "_content_v_version_sections_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_content_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_content_v_version_contacts" ADD CONSTRAINT "_content_v_version_contacts_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_content_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_content_v_version_detail_event_schedules" ADD CONSTRAINT "_content_v_version_detail_event_schedules_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_content_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_content_v_version_detail_event_schedules" ADD CONSTRAINT "_content_v_version_detail_event_schedules_campus_id_889217e5_fk" FOREIGN KEY ("campus_id") REFERENCES "public"."content"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_content_v" ADD CONSTRAINT "_content_v_parent_id_content_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."content"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_content_v" ADD CONSTRAINT "_content_v_version_thumbnail_id_media_id_fk" FOREIGN KEY ("version_thumbnail_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_content_v" ADD CONSTRAINT "_content_v_version_detail_discipline_faculty_id_content_id_fk" FOREIGN KEY ("version_detail_discipline_faculty_id") REFERENCES "public"."content"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_content_v" ADD CONSTRAINT "_content_v_version_seo_og_image_id_media_id_fk" FOREIGN KEY ("version_seo_og_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_content_v" ADD CONSTRAINT "_content_v_version_detail_student_work_discipline_c_58dee480_fk" FOREIGN KEY ("version_detail_student_work_discipline_content_item_id_id") REFERENCES "public"."content"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_content_v" ADD CONSTRAINT "_content_v_version_detail_student_award_recipient_i_4d2ea67f_fk" FOREIGN KEY ("version_detail_student_award_recipient_id") REFERENCES "public"."content"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_content_v" ADD CONSTRAINT "_content_v_version_detail_job_campus_content_item_i_de9f8107_fk" FOREIGN KEY ("version_detail_job_campus_content_item_id_id") REFERENCES "public"."content"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_content_v_rels" ADD CONSTRAINT "_content_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_content_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_content_v_rels" ADD CONSTRAINT "_content_v_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_content_v_rels" ADD CONSTRAINT "_content_v_rels_terms_fk" FOREIGN KEY ("terms_id") REFERENCES "public"."terms"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_content_v_rels" ADD CONSTRAINT "_content_v_rels_content_fk" FOREIGN KEY ("content_id") REFERENCES "public"."content"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "terms" ADD CONSTRAINT "terms_taxonomy_id_taxonomies_id_fk" FOREIGN KEY ("taxonomy_id") REFERENCES "public"."taxonomies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "collaborators" ADD CONSTRAINT "collaborators_logo_id_media_id_fk" FOREIGN KEY ("logo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "users_sessions" ADD CONSTRAINT "users_sessions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."payload_locked_documents"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_content_fk" FOREIGN KEY ("content_id") REFERENCES "public"."content"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_taxonomies_fk" FOREIGN KEY ("taxonomies_id") REFERENCES "public"."taxonomies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_terms_fk" FOREIGN KEY ("terms_id") REFERENCES "public"."terms"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_collaborators_fk" FOREIGN KEY ("collaborators_id") REFERENCES "public"."collaborators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_contact_details_fk" FOREIGN KEY ("contact_details_id") REFERENCES "public"."contact_details"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_site_settings_fk" FOREIGN KEY ("site_settings_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_themes_fk" FOREIGN KEY ("themes_id") REFERENCES "public"."themes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."payload_preferences"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "navigation_header_children_grandchildren" ADD CONSTRAINT "navigation_header_children_grandchildren_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."navigation_header_children"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "navigation_header_children" ADD CONSTRAINT "navigation_header_children_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."navigation_header"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "navigation_header" ADD CONSTRAINT "navigation_header_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."navigation"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "navigation_footer" ADD CONSTRAINT "navigation_footer_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."navigation"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "content_blocks_text_order_idx" ON "content_blocks_text" USING btree ("_order");
  CREATE INDEX "content_blocks_text_parent_id_idx" ON "content_blocks_text" USING btree ("_parent_id");
  CREATE INDEX "content_blocks_text_path_idx" ON "content_blocks_text" USING btree ("_path");
  CREATE INDEX "content_blocks_image_order_idx" ON "content_blocks_image" USING btree ("_order");
  CREATE INDEX "content_blocks_image_parent_id_idx" ON "content_blocks_image" USING btree ("_parent_id");
  CREATE INDEX "content_blocks_image_path_idx" ON "content_blocks_image" USING btree ("_path");
  CREATE INDEX "content_blocks_image_media_idx" ON "content_blocks_image" USING btree ("media_id");
  CREATE INDEX "content_blocks_video_order_idx" ON "content_blocks_video" USING btree ("_order");
  CREATE INDEX "content_blocks_video_parent_id_idx" ON "content_blocks_video" USING btree ("_parent_id");
  CREATE INDEX "content_blocks_video_path_idx" ON "content_blocks_video" USING btree ("_path");
  CREATE INDEX "content_blocks_video_media_idx" ON "content_blocks_video" USING btree ("media_id");
  CREATE INDEX "content_blocks_reference_order_idx" ON "content_blocks_reference" USING btree ("_order");
  CREATE INDEX "content_blocks_reference_parent_id_idx" ON "content_blocks_reference" USING btree ("_parent_id");
  CREATE INDEX "content_blocks_reference_path_idx" ON "content_blocks_reference" USING btree ("_path");
  CREATE INDEX "content_blocks_reference_item_idx" ON "content_blocks_reference" USING btree ("item_id");
  CREATE INDEX "content_blocks_link_order_idx" ON "content_blocks_link" USING btree ("_order");
  CREATE INDEX "content_blocks_link_parent_id_idx" ON "content_blocks_link" USING btree ("_parent_id");
  CREATE INDEX "content_blocks_link_path_idx" ON "content_blocks_link" USING btree ("_path");
  CREATE INDEX "content_blocks_link_media_idx" ON "content_blocks_link" USING btree ("media_id");
  CREATE INDEX "content_blocks_link_item_idx" ON "content_blocks_link" USING btree ("item_id");
  CREATE INDEX "content_sections_order_idx" ON "content_sections" USING btree ("_order");
  CREATE INDEX "content_sections_parent_id_idx" ON "content_sections" USING btree ("_parent_id");
  CREATE INDEX "content_contacts_order_idx" ON "content_contacts" USING btree ("_order");
  CREATE INDEX "content_contacts_parent_id_idx" ON "content_contacts" USING btree ("_parent_id");
  CREATE INDEX "content_detail_event_schedules_order_idx" ON "content_detail_event_schedules" USING btree ("_order");
  CREATE INDEX "content_detail_event_schedules_parent_id_idx" ON "content_detail_event_schedules" USING btree ("_parent_id");
  CREATE INDEX "content_detail_event_schedules_campus_idx" ON "content_detail_event_schedules" USING btree ("campus_id");
  CREATE INDEX "content_content_type_idx" ON "content" USING btree ("content_type");
  CREATE UNIQUE INDEX "content_slug_idx" ON "content" USING btree ("slug");
  CREATE INDEX "content_thumbnail_idx" ON "content" USING btree ("thumbnail_id");
  CREATE INDEX "content_detail_discipline_detail_discipline_faculty_idx" ON "content" USING btree ("detail_discipline_faculty_id");
  CREATE INDEX "content_detail_student_work_detail_student_work_discipli_idx" ON "content" USING btree ("detail_student_work_discipline_content_item_id_id");
  CREATE INDEX "content_detail_student_award_detail_student_award_recipi_idx" ON "content" USING btree ("detail_student_award_recipient_id");
  CREATE INDEX "content_detail_job_detail_job_campus_content_item_id_idx" ON "content" USING btree ("detail_job_campus_content_item_id_id");
  CREATE INDEX "content_seo_seo_og_image_idx" ON "content" USING btree ("seo_og_image_id");
  CREATE UNIQUE INDEX "content_legacy_id_idx" ON "content" USING btree ("legacy_id");
  CREATE INDEX "content_updated_at_idx" ON "content" USING btree ("updated_at");
  CREATE INDEX "content_created_at_idx" ON "content" USING btree ("created_at");
  CREATE INDEX "content__status_idx" ON "content" USING btree ("_status");
  CREATE INDEX "content_rels_order_idx" ON "content_rels" USING btree ("order");
  CREATE INDEX "content_rels_parent_idx" ON "content_rels" USING btree ("parent_id");
  CREATE INDEX "content_rels_path_idx" ON "content_rels" USING btree ("path");
  CREATE INDEX "content_rels_media_id_idx" ON "content_rels" USING btree ("media_id");
  CREATE INDEX "content_rels_terms_id_idx" ON "content_rels" USING btree ("terms_id");
  CREATE INDEX "content_rels_content_id_idx" ON "content_rels" USING btree ("content_id");
  CREATE INDEX "_content_v_blocks_text_order_idx" ON "_content_v_blocks_text" USING btree ("_order");
  CREATE INDEX "_content_v_blocks_text_parent_id_idx" ON "_content_v_blocks_text" USING btree ("_parent_id");
  CREATE INDEX "_content_v_blocks_text_path_idx" ON "_content_v_blocks_text" USING btree ("_path");
  CREATE INDEX "_content_v_blocks_image_order_idx" ON "_content_v_blocks_image" USING btree ("_order");
  CREATE INDEX "_content_v_blocks_image_parent_id_idx" ON "_content_v_blocks_image" USING btree ("_parent_id");
  CREATE INDEX "_content_v_blocks_image_path_idx" ON "_content_v_blocks_image" USING btree ("_path");
  CREATE INDEX "_content_v_blocks_image_media_idx" ON "_content_v_blocks_image" USING btree ("media_id");
  CREATE INDEX "_content_v_blocks_video_order_idx" ON "_content_v_blocks_video" USING btree ("_order");
  CREATE INDEX "_content_v_blocks_video_parent_id_idx" ON "_content_v_blocks_video" USING btree ("_parent_id");
  CREATE INDEX "_content_v_blocks_video_path_idx" ON "_content_v_blocks_video" USING btree ("_path");
  CREATE INDEX "_content_v_blocks_video_media_idx" ON "_content_v_blocks_video" USING btree ("media_id");
  CREATE INDEX "_content_v_blocks_reference_order_idx" ON "_content_v_blocks_reference" USING btree ("_order");
  CREATE INDEX "_content_v_blocks_reference_parent_id_idx" ON "_content_v_blocks_reference" USING btree ("_parent_id");
  CREATE INDEX "_content_v_blocks_reference_path_idx" ON "_content_v_blocks_reference" USING btree ("_path");
  CREATE INDEX "_content_v_blocks_reference_item_idx" ON "_content_v_blocks_reference" USING btree ("item_id");
  CREATE INDEX "_content_v_blocks_link_order_idx" ON "_content_v_blocks_link" USING btree ("_order");
  CREATE INDEX "_content_v_blocks_link_parent_id_idx" ON "_content_v_blocks_link" USING btree ("_parent_id");
  CREATE INDEX "_content_v_blocks_link_path_idx" ON "_content_v_blocks_link" USING btree ("_path");
  CREATE INDEX "_content_v_blocks_link_media_idx" ON "_content_v_blocks_link" USING btree ("media_id");
  CREATE INDEX "_content_v_blocks_link_item_idx" ON "_content_v_blocks_link" USING btree ("item_id");
  CREATE INDEX "_content_v_version_sections_order_idx" ON "_content_v_version_sections" USING btree ("_order");
  CREATE INDEX "_content_v_version_sections_parent_id_idx" ON "_content_v_version_sections" USING btree ("_parent_id");
  CREATE INDEX "_content_v_version_contacts_order_idx" ON "_content_v_version_contacts" USING btree ("_order");
  CREATE INDEX "_content_v_version_contacts_parent_id_idx" ON "_content_v_version_contacts" USING btree ("_parent_id");
  CREATE INDEX "_content_v_version_detail_event_schedules_order_idx" ON "_content_v_version_detail_event_schedules" USING btree ("_order");
  CREATE INDEX "_content_v_version_detail_event_schedules_parent_id_idx" ON "_content_v_version_detail_event_schedules" USING btree ("_parent_id");
  CREATE INDEX "_content_v_version_detail_event_schedules_campus_idx" ON "_content_v_version_detail_event_schedules" USING btree ("campus_id");
  CREATE INDEX "_content_v_parent_idx" ON "_content_v" USING btree ("parent_id");
  CREATE INDEX "_content_v_version_version_content_type_idx" ON "_content_v" USING btree ("version_content_type");
  CREATE INDEX "_content_v_version_version_slug_idx" ON "_content_v" USING btree ("version_slug");
  CREATE INDEX "_content_v_version_version_thumbnail_idx" ON "_content_v" USING btree ("version_thumbnail_id");
  CREATE INDEX "_content_v_version_detail_discipline_version_detail_disc_idx" ON "_content_v" USING btree ("version_detail_discipline_faculty_id");
  CREATE INDEX "_content_v_version_detail_student_work_version_detail_st_idx" ON "_content_v" USING btree ("version_detail_student_work_discipline_content_item_id_id");
  CREATE INDEX "_content_v_version_detail_student_award_version_detail_s_idx" ON "_content_v" USING btree ("version_detail_student_award_recipient_id");
  CREATE INDEX "_content_v_version_detail_job_version_detail_job_campus__idx" ON "_content_v" USING btree ("version_detail_job_campus_content_item_id_id");
  CREATE INDEX "_content_v_version_seo_version_seo_og_image_idx" ON "_content_v" USING btree ("version_seo_og_image_id");
  CREATE INDEX "_content_v_version_version_legacy_id_idx" ON "_content_v" USING btree ("version_legacy_id");
  CREATE INDEX "_content_v_version_version_updated_at_idx" ON "_content_v" USING btree ("version_updated_at");
  CREATE INDEX "_content_v_version_version_created_at_idx" ON "_content_v" USING btree ("version_created_at");
  CREATE INDEX "_content_v_version_version__status_idx" ON "_content_v" USING btree ("version__status");
  CREATE INDEX "_content_v_created_at_idx" ON "_content_v" USING btree ("created_at");
  CREATE INDEX "_content_v_updated_at_idx" ON "_content_v" USING btree ("updated_at");
  CREATE INDEX "_content_v_latest_idx" ON "_content_v" USING btree ("latest");
  CREATE INDEX "_content_v_rels_order_idx" ON "_content_v_rels" USING btree ("order");
  CREATE INDEX "_content_v_rels_parent_idx" ON "_content_v_rels" USING btree ("parent_id");
  CREATE INDEX "_content_v_rels_path_idx" ON "_content_v_rels" USING btree ("path");
  CREATE INDEX "_content_v_rels_media_id_idx" ON "_content_v_rels" USING btree ("media_id");
  CREATE INDEX "_content_v_rels_terms_id_idx" ON "_content_v_rels" USING btree ("terms_id");
  CREATE INDEX "_content_v_rels_content_id_idx" ON "_content_v_rels" USING btree ("content_id");
  CREATE UNIQUE INDEX "media_legacy_id_idx" ON "media" USING btree ("legacy_id");
  CREATE INDEX "media_updated_at_idx" ON "media" USING btree ("updated_at");
  CREATE INDEX "media_created_at_idx" ON "media" USING btree ("created_at");
  CREATE UNIQUE INDEX "media_filename_idx" ON "media" USING btree ("filename");
  CREATE INDEX "media_sizes_thumb_sizes_thumb_filename_idx" ON "media" USING btree ("sizes_thumb_filename");
  CREATE INDEX "media_sizes_medium_sizes_medium_filename_idx" ON "media" USING btree ("sizes_medium_filename");
  CREATE INDEX "media_sizes_large_sizes_large_filename_idx" ON "media" USING btree ("sizes_large_filename");
  CREATE UNIQUE INDEX "taxonomies_key_idx" ON "taxonomies" USING btree ("key");
  CREATE INDEX "taxonomies_updated_at_idx" ON "taxonomies" USING btree ("updated_at");
  CREATE INDEX "taxonomies_created_at_idx" ON "taxonomies" USING btree ("created_at");
  CREATE INDEX "terms_taxonomy_idx" ON "terms" USING btree ("taxonomy_id");
  CREATE UNIQUE INDEX "terms_slug_idx" ON "terms" USING btree ("slug");
  CREATE INDEX "terms_updated_at_idx" ON "terms" USING btree ("updated_at");
  CREATE INDEX "terms_created_at_idx" ON "terms" USING btree ("created_at");
  CREATE UNIQUE INDEX "collaborators_slug_idx" ON "collaborators" USING btree ("slug");
  CREATE INDEX "collaborators_logo_idx" ON "collaborators" USING btree ("logo_id");
  CREATE UNIQUE INDEX "collaborators_legacy_id_idx" ON "collaborators" USING btree ("legacy_id");
  CREATE INDEX "collaborators_updated_at_idx" ON "collaborators" USING btree ("updated_at");
  CREATE INDEX "collaborators_created_at_idx" ON "collaborators" USING btree ("created_at");
  CREATE UNIQUE INDEX "contact_details_legacy_id_idx" ON "contact_details" USING btree ("legacy_id");
  CREATE INDEX "contact_details_updated_at_idx" ON "contact_details" USING btree ("updated_at");
  CREATE INDEX "contact_details_created_at_idx" ON "contact_details" USING btree ("created_at");
  CREATE UNIQUE INDEX "site_settings_key_idx" ON "site_settings" USING btree ("key");
  CREATE INDEX "site_settings_updated_at_idx" ON "site_settings" USING btree ("updated_at");
  CREATE INDEX "site_settings_created_at_idx" ON "site_settings" USING btree ("created_at");
  CREATE UNIQUE INDEX "themes_legacy_id_idx" ON "themes" USING btree ("legacy_id");
  CREATE INDEX "themes_updated_at_idx" ON "themes" USING btree ("updated_at");
  CREATE INDEX "themes_created_at_idx" ON "themes" USING btree ("created_at");
  CREATE INDEX "users_sessions_order_idx" ON "users_sessions" USING btree ("_order");
  CREATE INDEX "users_sessions_parent_id_idx" ON "users_sessions" USING btree ("_parent_id");
  CREATE INDEX "users_updated_at_idx" ON "users" USING btree ("updated_at");
  CREATE INDEX "users_created_at_idx" ON "users" USING btree ("created_at");
  CREATE UNIQUE INDEX "users_email_idx" ON "users" USING btree ("email");
  CREATE UNIQUE INDEX "payload_kv_key_idx" ON "payload_kv" USING btree ("key");
  CREATE INDEX "payload_locked_documents_global_slug_idx" ON "payload_locked_documents" USING btree ("global_slug");
  CREATE INDEX "payload_locked_documents_updated_at_idx" ON "payload_locked_documents" USING btree ("updated_at");
  CREATE INDEX "payload_locked_documents_created_at_idx" ON "payload_locked_documents" USING btree ("created_at");
  CREATE INDEX "payload_locked_documents_rels_order_idx" ON "payload_locked_documents_rels" USING btree ("order");
  CREATE INDEX "payload_locked_documents_rels_parent_idx" ON "payload_locked_documents_rels" USING btree ("parent_id");
  CREATE INDEX "payload_locked_documents_rels_path_idx" ON "payload_locked_documents_rels" USING btree ("path");
  CREATE INDEX "payload_locked_documents_rels_content_id_idx" ON "payload_locked_documents_rels" USING btree ("content_id");
  CREATE INDEX "payload_locked_documents_rels_media_id_idx" ON "payload_locked_documents_rels" USING btree ("media_id");
  CREATE INDEX "payload_locked_documents_rels_taxonomies_id_idx" ON "payload_locked_documents_rels" USING btree ("taxonomies_id");
  CREATE INDEX "payload_locked_documents_rels_terms_id_idx" ON "payload_locked_documents_rels" USING btree ("terms_id");
  CREATE INDEX "payload_locked_documents_rels_collaborators_id_idx" ON "payload_locked_documents_rels" USING btree ("collaborators_id");
  CREATE INDEX "payload_locked_documents_rels_contact_details_id_idx" ON "payload_locked_documents_rels" USING btree ("contact_details_id");
  CREATE INDEX "payload_locked_documents_rels_site_settings_id_idx" ON "payload_locked_documents_rels" USING btree ("site_settings_id");
  CREATE INDEX "payload_locked_documents_rels_themes_id_idx" ON "payload_locked_documents_rels" USING btree ("themes_id");
  CREATE INDEX "payload_locked_documents_rels_users_id_idx" ON "payload_locked_documents_rels" USING btree ("users_id");
  CREATE INDEX "payload_preferences_key_idx" ON "payload_preferences" USING btree ("key");
  CREATE INDEX "payload_preferences_updated_at_idx" ON "payload_preferences" USING btree ("updated_at");
  CREATE INDEX "payload_preferences_created_at_idx" ON "payload_preferences" USING btree ("created_at");
  CREATE INDEX "payload_preferences_rels_order_idx" ON "payload_preferences_rels" USING btree ("order");
  CREATE INDEX "payload_preferences_rels_parent_idx" ON "payload_preferences_rels" USING btree ("parent_id");
  CREATE INDEX "payload_preferences_rels_path_idx" ON "payload_preferences_rels" USING btree ("path");
  CREATE INDEX "payload_preferences_rels_users_id_idx" ON "payload_preferences_rels" USING btree ("users_id");
  CREATE INDEX "payload_migrations_updated_at_idx" ON "payload_migrations" USING btree ("updated_at");
  CREATE INDEX "payload_migrations_created_at_idx" ON "payload_migrations" USING btree ("created_at");
  CREATE INDEX "navigation_header_children_grandchildren_order_idx" ON "navigation_header_children_grandchildren" USING btree ("_order");
  CREATE INDEX "navigation_header_children_grandchildren_parent_id_idx" ON "navigation_header_children_grandchildren" USING btree ("_parent_id");
  CREATE INDEX "navigation_header_children_order_idx" ON "navigation_header_children" USING btree ("_order");
  CREATE INDEX "navigation_header_children_parent_id_idx" ON "navigation_header_children" USING btree ("_parent_id");
  CREATE INDEX "navigation_header_order_idx" ON "navigation_header" USING btree ("_order");
  CREATE INDEX "navigation_header_parent_id_idx" ON "navigation_header" USING btree ("_parent_id");
  CREATE INDEX "navigation_footer_order_idx" ON "navigation_footer" USING btree ("_order");
  CREATE INDEX "navigation_footer_parent_id_idx" ON "navigation_footer" USING btree ("_parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "content_blocks_text" CASCADE;
  DROP TABLE "content_blocks_image" CASCADE;
  DROP TABLE "content_blocks_video" CASCADE;
  DROP TABLE "content_blocks_reference" CASCADE;
  DROP TABLE "content_blocks_link" CASCADE;
  DROP TABLE "content_sections" CASCADE;
  DROP TABLE "content_contacts" CASCADE;
  DROP TABLE "content_detail_event_schedules" CASCADE;
  DROP TABLE "content" CASCADE;
  DROP TABLE "content_rels" CASCADE;
  DROP TABLE "_content_v_blocks_text" CASCADE;
  DROP TABLE "_content_v_blocks_image" CASCADE;
  DROP TABLE "_content_v_blocks_video" CASCADE;
  DROP TABLE "_content_v_blocks_reference" CASCADE;
  DROP TABLE "_content_v_blocks_link" CASCADE;
  DROP TABLE "_content_v_version_sections" CASCADE;
  DROP TABLE "_content_v_version_contacts" CASCADE;
  DROP TABLE "_content_v_version_detail_event_schedules" CASCADE;
  DROP TABLE "_content_v" CASCADE;
  DROP TABLE "_content_v_rels" CASCADE;
  DROP TABLE "media" CASCADE;
  DROP TABLE "taxonomies" CASCADE;
  DROP TABLE "terms" CASCADE;
  DROP TABLE "collaborators" CASCADE;
  DROP TABLE "contact_details" CASCADE;
  DROP TABLE "site_settings" CASCADE;
  DROP TABLE "themes" CASCADE;
  DROP TABLE "users_sessions" CASCADE;
  DROP TABLE "users" CASCADE;
  DROP TABLE "payload_kv" CASCADE;
  DROP TABLE "payload_locked_documents" CASCADE;
  DROP TABLE "payload_locked_documents_rels" CASCADE;
  DROP TABLE "payload_preferences" CASCADE;
  DROP TABLE "payload_preferences_rels" CASCADE;
  DROP TABLE "payload_migrations" CASCADE;
  DROP TABLE "navigation_header_children_grandchildren" CASCADE;
  DROP TABLE "navigation_header_children" CASCADE;
  DROP TABLE "navigation_header" CASCADE;
  DROP TABLE "navigation_footer" CASCADE;
  DROP TABLE "navigation" CASCADE;
  DROP TYPE "public"."enum_content_sections_type";
  DROP TYPE "public"."enum_content_sections_structured_content_type";
  DROP TYPE "public"."enum_content_sections_structured_mode";
  DROP TYPE "public"."enum_content_contacts_type";
  DROP TYPE "public"."enum_content_content_type";
  DROP TYPE "public"."enum_content_template";
  DROP TYPE "public"."enum_content_status";
  DROP TYPE "public"."enum__content_v_version_sections_type";
  DROP TYPE "public"."enum__content_v_version_sections_structured_content_type";
  DROP TYPE "public"."enum__content_v_version_sections_structured_mode";
  DROP TYPE "public"."enum__content_v_version_contacts_type";
  DROP TYPE "public"."enum__content_v_version_content_type";
  DROP TYPE "public"."enum__content_v_version_template";
  DROP TYPE "public"."enum__content_v_version_status";
  DROP TYPE "public"."enum_contact_details_type";
  DROP TYPE "public"."enum_site_settings_value_type";
  DROP TYPE "public"."enum_users_role";`)
}
