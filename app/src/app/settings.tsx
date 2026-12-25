import { useMutation } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useEffectEvent, useState } from 'react'
import { Linking, Platform, View } from 'react-native'
import { AddressField } from '../cards/AddressField'
import { call, useAction, useChange } from '../lib/api'
import { saveText } from '../lib/files'
import { isoDay } from '../lib/format'
import { pointOf } from '../lib/place'
import { useMe } from '../lib/roles'
import { useSession } from '../lib/session'
import { toSheet } from '../lib/spreadsheet'
import { Button, Done, Field, Link, Panel, Problem, Row, Screen, Select, T, Toggle } from '../ui'
import { SignOutButton } from '../ui/Account'
import { Map } from '../ui/map/Map'

const timezones = {
  'America/New_York': 'Eastern',
  'America/Chicago': 'Central',
  'America/Denver': 'Mountain',
  'America/Phoenix': 'Arizona',
  'America/Los_Angeles': 'Pacific',
  'America/Anchorage': 'Alaska',
  'Pacific/Honolulu': 'Hawaii',
}

export default function Settings() {
  const { pastor, lead, has } = useMe()
  return (
    <Screen title="Settings" back width={640}>
      {pastor && <Church />}
      {has('pastor', 'admin', 'visitation') && <Calendar />}
      {lead && <Assistant />}
      {lead && <Data />}
      <SignOutButton />
    </Screen>
  )
}

function Church() {
  const { data: church } = useAction('getChurch')
  const [moving, setMoving] = useState(false)
  const save = useChange('saveChurch')
  if (!church) return null
  const pin = pointOf(church)
  return (
    <Panel>
      <View style={{ padding: 20, gap: 14 }}>
        <T as="h2">Your church</T>
        <Field title="Name" value={church.name} onSave={(name) => save.mutate({ name })} />
        <Select
          title="Time zone"
          value={church.timezone}
          onChange={(timezone) => save.mutate({ timezone })}
          options={Object.entries(timezones).map(([value, name]) => ({ value, name }))}
        />
        <Select
          title="Remove contacts after"
          value={church.contactExpiryMonths}
          onChange={(contactExpiryMonths) => save.mutate({ contactExpiryMonths })}
          options={[3, 6, 12, 24].map((value) => ({ value, name: `${value} months without activity` }))}
        />
        {moving ? (
          <AddressField
            onCancel={() => setMoving(false)}
            onPick={({ address, city, state, zip, lon, lat }) => {
              save.mutate({ address: `${address}, ${city}, ${state} ${zip}`, lon: lon ?? null, lat: lat ?? null })
              setMoving(false)
            }}
          />
        ) : (
          <Row>
            <T style={{ flex: 1 }}>{church.address ?? 'Add the address, so routes can start at the church.'}</T>
            <Link title={church.address ? 'Change' : 'Add address'} onPress={() => setMoving(true)} />
          </Row>
        )}
        <T as="small">{pin ? 'Tap the map to move the pin.' : 'Zoom in and tap the map to place the church.'}</T>
        <Problem error={save.error} />
      </View>
      <Map
        inPage
        label="Where the church is"
        style={{ height: 240 }}
        dots={pin ? [{ ...pin, id: 'church', fill: '#1f62c9', size: 14 }] : []}
        onTap={({ lon, lat }) => save.mutate({ lon, lat })}
      />
    </Panel>
  )
}

function Calendar() {
  const { data: calendar, error } = useAction('getCalendar', { inApp: Platform.OS !== 'web' })
  const reset = useChange('resetCalendar')
  const connect = useChange('connectGoogle')
  // Google sends people back here with these.
  const { code, state } = useLocalSearchParams<{ code?: string; state?: string }>()
  const finish = useEffectEvent(() => {
    if (!code || !state) return
    router.setParams({ code: undefined, state: undefined })
    connect.mutate({ code, state })
  })
  useEffect(() => finish(), [code])
  if (!calendar) return <Problem error={error} />
  const { google, googleUrl, feedUrl } = calendar
  return (
    <Panel pad>
      <T as="h2">Your calendar</T>
      <T>Visits with a time show up in your calendar, with the real name and address.</T>
      {google && <Done>Google Calendar is connected</Done>}
      <Row wrap gap={8}>
        {!google && googleUrl && (
          <Button kind="main" title="Connect Google Calendar" onPress={() => void Linking.openURL(googleUrl)} />
        )}
        <Button
          title="Add to Apple Calendar"
          onPress={() => void Linking.openURL(feedUrl.replace(/^https?/, 'webcal'))}
        />
      </Row>
      <T as="small">For Outlook and other calendars, subscribe to this private address:</T>
      <T as="small" selectable>
        {feedUrl}
      </T>
      <T as="small">Anyone with the address can see your visits. If it gets out, make a new one.</T>
      <Link title="Make a new address and disconnect" onPress={() => reset.mutate()} />
      <Problem error={reset.error ?? connect.error} />
    </Panel>
  )
}

function Assistant() {
  const { pastor } = useMe()
  const { server } = useSession()
  const { data: church } = useAction('getChurch')
  const allow = useChange('allowAssistants')
  const disconnect = useChange('disconnectAssistants')
  if (!church) return null
  return (
    <Panel pad>
      <T as="h2">Assistants</T>
      <T>
        Claude or another assistant can spot who is drifting away and book visits. It sees a code in place of each
        person, never a name or address.
      </T>
      {pastor && (
        <Toggle
          title="Allow assistants"
          about="For you and your admins"
          on={church.assistants}
          onChange={(on) => allow.mutate({ allow: on })}
        />
      )}
      {church.assistants ? (
        <>
          <T as="small">In Claude, open Settings, then Connectors, add a custom connector, and use this address:</T>
          <T weight={500} selectable>
            {server}/mcp
          </T>
          <T as="small">
            Visits you add to your calendar show real names. An assistant that can read your calendar will see those.
          </T>
          {disconnect.isSuccess ? (
            <Done>Disconnected. Any that were connected stop within an hour.</Done>
          ) : (
            <Link title="Disconnect my assistants" onPress={() => disconnect.mutate()} />
          )}
        </>
      ) : (
        !pastor && <T as="small">Your pastor has not turned this on.</T>
      )}
      <Problem error={allow.error ?? disconnect.error} />
    </Panel>
  )
}

function Data() {
  const { pastor } = useMe()
  const save = useMutation({
    mutationFn: async (kind: 'sheet' | 'everything') => {
      const everything = await call('exportAll')
      const today = isoDay(new Date())
      await (kind === 'sheet'
        ? saveText(`people-${today}.csv`, toSheet(everything))
        : saveText(`church-cards-${today}.json`, JSON.stringify(everything, null, 2)))
    },
  })
  return (
    <Panel pad>
      <T as="h2">Your data</T>
      <Button title="Import people from a spreadsheet" onPress={() => router.push('/import')} />
      {pastor && (
        <>
          <Button
            title="Download people as a spreadsheet"
            disabled={save.isPending}
            onPress={() => save.mutate('sheet')}
          />
          <Button title="Download everything" disabled={save.isPending} onPress={() => save.mutate('everything')} />
          <T as="small">
            Downloads hold private details{Platform.OS === 'web' ? '. Delete the file when you are done' : ''}. Each one
            is written in the access log.
          </T>
        </>
      )}
      <Problem error={save.error} />
    </Panel>
  )
}
