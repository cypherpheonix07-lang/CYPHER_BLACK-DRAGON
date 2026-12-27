"""add_provider_test_runs_github_bookmarks_and_project_workspace_items

Revision ID: 7c3e9a1f4b28
Revises: b297abdbe239
Create Date: 2026-12-27 16:18:00.000000
"""

from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '7c3e9a1f4b28'
down_revision: Union[str, Sequence[str], None] = 'b297abdbe239'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('provider_test_runs',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('user_id', sa.String(length=36), nullable=True),
    sa.Column('provider_slug', sa.String(length=40), nullable=False),
    sa.Column('model_identifier', sa.String(length=120), nullable=True),
    sa.Column('test_kind', sa.String(length=32), nullable=False),
    sa.Column('prompt_preview', sa.String(length=240), nullable=False),
    sa.Column('status', sa.String(length=24), nullable=False),
    sa.Column('provider_state', sa.String(length=32), nullable=False),
    sa.Column('error_category', sa.String(length=32), nullable=False),
    sa.Column('http_status', sa.Integer(), nullable=True),
    sa.Column('latency_ms', sa.Float(), nullable=False),
    sa.Column('tokens_in', sa.Integer(), nullable=False),
    sa.Column('tokens_out', sa.Integer(), nullable=False),
    sa.Column('response_preview', sa.Text(), nullable=False),
    sa.Column('error_message', sa.Text(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_provider_test_runs_created_at'), 'provider_test_runs', ['created_at'], unique=False)
    op.create_index(op.f('ix_provider_test_runs_provider_slug'), 'provider_test_runs', ['provider_slug'], unique=False)
    op.create_index(op.f('ix_provider_test_runs_user_id'), 'provider_test_runs', ['user_id'], unique=False)
    op.create_table('github_repo_bookmarks',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('user_id', sa.String(length=36), nullable=False),
    sa.Column('full_name', sa.String(length=180), nullable=False),
    sa.Column('html_url', sa.String(length=255), nullable=False),
    sa.Column('description', sa.Text(), nullable=False),
    sa.Column('language', sa.String(length=64), nullable=False),
    sa.Column('stars', sa.Integer(), nullable=False),
    sa.Column('forks', sa.Integer(), nullable=False),
    sa.Column('license_spdx', sa.String(length=64), nullable=False),
    sa.Column('topics_json', sa.JSON(), nullable=False),
    sa.Column('notes', sa.Text(), nullable=False),
    sa.Column('assessment_json', sa.JSON(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_github_repo_bookmarks_user_id'), 'github_repo_bookmarks', ['user_id'], unique=False)
    op.create_table('project_workspace_items',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('user_id', sa.String(length=36), nullable=False),
    sa.Column('name', sa.String(length=140), nullable=False),
    sa.Column('description', sa.Text(), nullable=False),
    sa.Column('status', sa.String(length=32), nullable=False),
    sa.Column('progress_pct', sa.Integer(), nullable=False),
    sa.Column('build_status', sa.String(length=32), nullable=False),
    sa.Column('repo_full_name', sa.String(length=180), nullable=True),
    sa.Column('notes', sa.Text(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_project_workspace_items_user_id'), 'project_workspace_items', ['user_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_project_workspace_items_user_id'), table_name='project_workspace_items')
    op.drop_table('project_workspace_items')
    op.drop_index(op.f('ix_github_repo_bookmarks_user_id'), table_name='github_repo_bookmarks')
    op.drop_table('github_repo_bookmarks')
    op.drop_index(op.f('ix_provider_test_runs_user_id'), table_name='provider_test_runs')
    op.drop_index(op.f('ix_provider_test_runs_provider_slug'), table_name='provider_test_runs')
    op.drop_index(op.f('ix_provider_test_runs_created_at'), table_name='provider_test_runs')
    op.drop_table('provider_test_runs')
