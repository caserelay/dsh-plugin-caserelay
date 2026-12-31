import { type Notice } from '@/shared/messages'
import { useTranslation } from '@/client/i18n'
import { useRef, useState } from 'react'
import { Disclosure } from '@/client/components/Disclosure'
import { Pagination } from '@/client/components/Pagination'
import { paginate } from '@/client/utils/pagination'

export function DraftQuestions({
  questions,
  defaultOpen,
}: {
  questions: Notice[]
  defaultOpen: boolean
}) {
  const t = useTranslation()
  const section = useRef<HTMLElement>(null)
  const [requested, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const { page, pages, rows, first } = paginate(questions, requested, size)
  function changePage(next: number) {
    setPage(next)
    section.current?.scrollIntoView({ block: 'start' })
  }
  return (
    <section className="draft-questions" ref={section}>
      <Disclosure
        title={t('draft.questionsCount', { count: questions.length })}
        defaultOpen={defaultOpen}
      >
        <ol start={first}>
          {rows.map((question, i) => (
            <li key={first + i}>{t.message(question)}</li>
          ))}
        </ol>
        {questions.length > 10 && (
          <Pagination
            label={t('section.questions')}
            unit="items"
            page={page}
            pages={pages}
            size={size}
            change={changePage}
            resize={(value) => {
              setSize(value)
              changePage(1)
            }}
          />
        )}
      </Disclosure>
    </section>
  )
}
