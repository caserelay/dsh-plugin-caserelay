import { type Notice } from '@/shared/messages'
import type { caseStore } from '@/client/dsh/cases'

export interface CaseTarget {
  stage: 'jira' | 'regression'
  module: string
  feature: string
}

export interface CaseFields {
  rules?: string[]
  jiraId?: string
  platforms?: string[]
  title: string
  category: string
  summary: string
  tags: string[]
  body: string
}

export interface CaseFilters {
  query: string
  stages: string[]
  platforms: string[]
  categories: string[]
  tags: string[]
}

export interface BusinessRule {
  title: string
  body: string
}

export type RuleMap = Record<string, BusinessRule>
export interface RuleFile extends BusinessRule {
  key: string
  source: string
}
export interface SaveRuleRequest {
  group: string
  key?: string
  previous: string | null
  rule: BusinessRule | null
}

export interface CaseItem extends CaseFields {
  resolvedRules?: RuleMap
  ruleError?: Notice
  createdAt?: string
  lastUpdated?: number
  jiraUrl?: string
  relatedCases?: string[]
  version?: string
  path: string
  environments: string[]
  platforms: string[]
  jira: string
  source: string
}

export type CaseStore = ReturnType<typeof caseStore>

export interface SaveCaseRequest {
  folder: string
  file?: string
  fromFolder?: string
  copy?: boolean
  source: string | null
  fields: CaseFields
}

export interface Step {
  action: string
  expected: string
}

export interface Section {
  heading: string
  content: string
}

export interface Outline {
  intro: string
  sections: Section[]
  steps: Step[]
}
