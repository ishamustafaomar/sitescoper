import React from 'react'
import { Body, Button, Container, Head, Heading, Html, Preview, Section, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'

interface Props {
  siteUrl?: string
  previousScore?: number
  currentScore?: number
  newIssueCount?: number
  fixedIssueCount?: number
  newIssues?: string[]
  fixedIssues?: string[]
  fullAccess?: boolean
  reportUrl?: string
}

const main = { backgroundColor: '#ffffff', fontFamily: 'Arial, Helvetica, sans-serif' }
const container = { padding: '28px 26px', maxWidth: '600px' }
const heading = { color: '#0d0d0d', fontSize: '24px', lineHeight: '32px', margin: '0 0 12px' }
const text = { color: '#3d3b37', fontSize: '14px', lineHeight: '22px', margin: '0 0 14px' }
const button = { backgroundColor: '#c65a3e', color: '#ffffff', fontSize: '14px', fontWeight: 700 as const, padding: '12px 20px', textDecoration: 'none', display: 'inline-block' }

const Email = ({ siteUrl = 'your site', previousScore = 0, currentScore = 0, newIssueCount = 0, fixedIssueCount = 0, newIssues = [], fixedIssues = [], fullAccess = false, reportUrl = 'https://sitescoper.com/dashboard' }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{`Your score this week: ${currentScore} (was ${previousScore}). ${newIssueCount} new issues, ${fixedIssueCount} fixed.`}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={heading}>Your weekly website re-scan</Heading>
        <Text style={text}>{siteUrl}</Text>
        <Text style={{ ...text, fontSize: '20px', fontWeight: 700 as const }}>Score: {previousScore} → {currentScore}</Text>
        <Text style={text}>{newIssueCount} new issue{newIssueCount === 1 ? '' : 's'} · {fixedIssueCount} fixed issue{fixedIssueCount === 1 ? '' : 's'}</Text>
        {fullAccess ? (
          <Section>
            {newIssues.length > 0 && <Text style={text}><strong>New:</strong> {newIssues.join(' · ')}</Text>}
            {fixedIssues.length > 0 && <Text style={text}><strong>Fixed:</strong> {fixedIssues.join(' · ')}</Text>}
          </Section>
        ) : (
          <Text style={text}>Issue details are included with Pro or an active Fix Pass. Upgrade to see the full weekly comparison.</Text>
        )}
        <Button style={button} href={fullAccess ? reportUrl : 'https://sitescoper.com/pricing'}>{fullAccess ? 'Open the full report' : 'Unlock weekly issue details'}</Button>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: Email,
  subject: (data: Record<string, any>) => `Your site score: ${data?.previousScore ?? 0} → ${data?.currentScore ?? 0} this week`,
  displayName: 'Weekly audit rescan digest',
  previewData: { siteUrl: 'https://example.com', previousScore: 68, currentScore: 74, newIssueCount: 2, fixedIssueCount: 3, newIssues: ['Unclear primary CTA'], fixedIssues: ['Missing meta description'], fullAccess: true, reportUrl: 'https://sitescoper.com/dashboard' },
} satisfies TemplateEntry
