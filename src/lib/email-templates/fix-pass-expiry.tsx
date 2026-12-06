import React from 'react'
import { Body, Button, Container, Head, Heading, Html, Preview, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'

interface Props {
  changeCount?: number
  reportUrl?: string
  daysLeft?: number
}

const main = { backgroundColor: '#ffffff', fontFamily: 'Arial, Helvetica, sans-serif' }
const container = { padding: '28px 26px', maxWidth: '600px' }
const heading = { color: '#0d0d0d', fontSize: '24px', lineHeight: '32px', margin: '0 0 14px' }
const text = { color: '#3d3b37', fontSize: '14px', lineHeight: '22px', margin: '0 0 16px' }
const button = { backgroundColor: '#c65a3e', color: '#ffffff', fontSize: '14px', fontWeight: 700 as const, padding: '12px 20px', textDecoration: 'none', display: 'inline-block' }

const Email = ({ changeCount = 0, reportUrl = 'https://sitescoper.com/dashboard', daysLeft = 5 }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{`Your Site Watch ends in ${daysLeft} days — ${changeCount} changes/regressions since your audit.`}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={heading}>Your Site Watch ends in {daysLeft} days</Heading>
        <Text style={text}>We found {changeCount} change{changeCount === 1 ? '' : 's'}/regression{changeCount === 1 ? '' : 's'} since your audit.</Text>
        <Text style={text}>Your $9 Fix Pass is now a $9 credit toward your first month of Pro. Pro keeps weekly Site Watch and score tracking going.</Text>
        <Button style={button} href={reportUrl}>Open your latest report</Button>
        <Text style={{ ...text, marginTop: '20px' }}><a href="https://sitescoper.com/pricing?interval=monthly" style={{ color: '#c65a3e' }}>Use the $9 Pro credit</a></Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: Email,
  subject: (data: Record<string, any>) => `Your Site Watch ends in ${data?.daysLeft ?? 5} days — ${data?.changeCount ?? 0} changes/regressions since your audit`,
  displayName: 'Fix Pass Site Watch expiry',
  previewData: { changeCount: 3, reportUrl: 'https://sitescoper.com/dashboard', daysLeft: 5 },
} satisfies TemplateEntry
