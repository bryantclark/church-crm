import { registerAppTool } from '@modelcontextprotocol/ext-apps/server'
import { z } from 'zod'
import { one } from '../action.ts'
import { fieldType } from '../actions/fields.ts'
import { changes, data, opensPanel, page, readOnly, type Context } from './tools.ts'

const question = z
  .object({
    question: z.string().trim().min(1).max(120),
    type: fieldType,
    choices: z.array(z.string().trim().min(1).max(60)).max(20).default([]).describe('Only for choice and multi_choice'),
  })
  .refine(
    ({ type, choices }) => type.endsWith('choice') === choices.length > 0,
    'Give choices for choice and multi_choice, and only for those',
  )

const survey = z.object({
  id: z.uuid().optional().describe('From list_surveys. Leave out to create a new survey'),
  name: z.string().trim().min(1).max(80),
  questions: z
    .array(question)
    .min(1)
    .max(20)
    .refine((all) => new Set(all.map((each) => each.question)).size === all.length, 'Ask each question once'),
})

export function registerSurveys({ server, query }: Context) {
  server.registerTool(
    'list_surveys',
    {
      title: 'List surveys',
      description:
        'Lists the surveys volunteers fill in at the door, with their questions. Answers are never included.',
      inputSchema: z.object({}),
      annotations: readOnly,
    },
    async () => data(await query((sql) => sql`select * from ai_surveys()`)),
  )

  registerAppTool(
    server,
    'save_survey',
    {
      title: 'Save survey',
      description:
        'Creates a survey for outings, or changes one when given its id. Questions replace the ones it had, in this ' +
        'order, so include those to keep. A question worded exactly as before keeps its past answers and choices. ' +
        "Keep surveys short, since volunteers fill them in while standing at a door. Never put a person's name in one.",
      inputSchema: survey,
      annotations: { ...changes, destructiveHint: true },
      _meta: opensPanel,
    },
    async ({ id = null, name, questions }) => {
      const saved = await query(
        (sql) => sql<{ id: string }[]>`select ai_save_survey(${id}, ${name}, ${sql.json(questions)}) as id`,
      )
      return page('Saved. The user can see it and pick it for an outing at', `/fields?survey=${one(saved).id}`)
    },
  )
}
