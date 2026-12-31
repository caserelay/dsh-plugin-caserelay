import { useTranslation, type Translate } from '@/client/i18n'
import {
  Button,
  HoverCard,
  IconFolderOpenOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useSyncExternalStore } from 'react'
import { generationSession } from '@/client/dsh/generationSession'
import { paths } from '@/client/router/routes'
import { useProjectRouter } from '@/client/router/useProjectRouter'
import type { CheckSession } from '@/types/execution'
import type { TicketProposal } from '@/types/generation'

const noSubscription = () => () => {}
const noSnapshot = () => undefined

function draftHint(t: Translate, proposal: TicketProposal) {
  const remaining = proposal.drafts.filter((row) => !row.receipt).length
  const questions = proposal.questions.length
  if (!remaining && (proposal.drafts.length || !questions)) return
  const lines = [
    remaining && t('draft.unsaved', { count: remaining }),
    questions && t('draft.pending', { count: questions }),
  ].filter(Boolean)
  return {
    description: proposal.folder + '\n' + lines.join(' · '),
    content: (
      <div className="caserelay-draft-preview">
        <strong>
          <IconFolderOpenOutlineRegular size={16} />
          {proposal.folder}
        </strong>
        <dl>
          {remaining > 0 && (
            <>
              <dt>{t('generate.unsaved')}</dt>
              <dd>{t('common.items', { count: remaining })}</dd>
            </>
          )}
          {questions > 0 && (
            <>
              <dt>{t('section.questions')}</dt>
              <dd>{t('draft.questionTotal', { count: questions })}</dd>
            </>
          )}
        </dl>
      </div>
    ),
  }
}

export function GenerateButton({ session }: { session?: CheckSession }) {
  const t = useTranslation()
  const { navigate } = useProjectRouter()
  const drafts = session && generationSession(session)
  const state = useSyncExternalStore(
    drafts?.subscribe ?? noSubscription,
    drafts?.snapshot ?? noSnapshot,
  )
  const hint = state?.proposal && draftHint(t, state.proposal)
  const description = hint?.description || t.message(state?.progress?.message)
  return (
    <HoverCard
      inline
      fitContent
      openDelayMs={200}
      disabled={!description}
      content={hint?.content ?? t.message(state?.progress?.message)}
      anchor={
        <Button
          variant="outline"
          className="generate-button"
          aria-description={description || undefined}
          data-has-drafts={hint ? true : undefined}
          onClick={() => navigate(paths.generate)}
        >
          {t('generate.title')}
        </Button>
      }
    />
  )
}
