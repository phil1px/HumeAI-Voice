-- Documents table for RAG knowledge base
create table documents (
  id bigserial primary key,
  content text not null,
  metadata jsonb not null default '{}',
  embedding halfvec(1536),
  created_at timestamptz default now()
);

-- HNSW index for fast cosine similarity search
create index on documents
  using hnsw (embedding halfvec_cosine_ops);

-- RPC function for similarity search
create or replace function match_documents(
  query_embedding halfvec(1536),
  match_threshold float default 0.7,
  match_count int default 5
)
returns table (
  id bigint,
  content text,
  metadata jsonb,
  similarity float
)
language sql stable
as $$
  select
    id,
    content,
    metadata,
    1 - (embedding <=> query_embedding) as similarity
  from documents
  where 1 - (embedding <=> query_embedding) > match_threshold
  order by embedding <=> query_embedding
  limit match_count;
$$;
