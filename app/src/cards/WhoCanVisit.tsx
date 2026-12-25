import { useAction } from '../lib/api'
import { canVisit } from '../lib/roles'
import { Options, Sheet } from '../ui'

type Props = { title?: string; open: boolean; onClose: () => void; onPick: (userId: string) => void }

export function WhoCanVisit({ title = 'Who can visit?', open, onClose, onPick }: Props) {
  const { data: staff = [] } = useAction('listStaff')
  return (
    <Sheet title={title} open={open} onClose={onClose}>
      <Options
        options={staff.filter(canVisit).map(({ id, name }) => ({ value: id, name }))}
        onPick={(userId) => {
          onClose()
          onPick(userId)
        }}
      />
    </Sheet>
  )
}
