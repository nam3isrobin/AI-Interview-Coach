-- 1. Create resumes storage bucket (private to protect candidate PII)
INSERT INTO storage.buckets (id, name, public)
VALUES ('resumes', 'resumes', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- Storage policies: anyone can upload resumes, read is restricted to service role / signed URLs
CREATE POLICY "Public Resume Upload"
ON storage.objects FOR INSERT
TO public
WITH CHECK (bucket_id = 'resumes');

-- Revoke/drop public read policy on storage objects to prevent unauthorized PII downloads
DROP POLICY IF EXISTS "Public Resume Read" ON storage.objects;

-- 2. Create interview_submissions table
CREATE TABLE IF NOT EXISTS public.interview_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    file_name TEXT NOT NULL,
    file_path TEXT,
    file_size INTEGER,
    job_description TEXT,
    overall_score INTEGER,
    strengths JSONB DEFAULT '[]'::jsonb,
    weaknesses JSONB DEFAULT '[]'::jsonb,
    question_count INTEGER DEFAULT 0,
    transcript JSONB DEFAULT '[]'::jsonb,
    full_report JSONB DEFAULT '{}'::jsonb
);

-- Enable RLS
ALTER TABLE public.interview_submissions ENABLE ROW LEVEL SECURITY;

-- Allow public insert (when candidate finishes interview evaluation)
CREATE POLICY "Allow public insert to interview_submissions"
ON public.interview_submissions FOR INSERT
TO public
WITH CHECK (true);

-- Revoke/drop public select policy to prevent anonymous extraction of candidate records and scores
DROP POLICY IF EXISTS "Allow public select from interview_submissions" ON public.interview_submissions;

-- Allow public UPDATE if upserting files in resumes bucket
CREATE POLICY "Public Resume Upsert"
ON storage.objects FOR UPDATE
TO public
USING (bucket_id = 'resumes')
WITH CHECK (bucket_id = 'resumes');
