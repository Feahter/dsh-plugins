import React from 'react'
import { estimateNew } from '../api.js'
export { createProject, startRun } from '../api.js'

export function useEstimate(params) {
  const [serverEstimate, setServerEstimate] = React.useState(null)

  React.useEffect(() => {
    let live = true
    const timer = setTimeout(() => {
      estimateNew(params).then(value => {
        if (!value || ![value.calls, value.estTokensIn, value.estTokensOut].every(Number.isFinite)) {
          throw new Error('服务端未返回有效估算')
        }
        if (live) setServerEstimate({ params, value })
      }).catch(() => {
        if (live) setServerEstimate({ params, error: true })
      })
    }, 300)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [params])

  return serverEstimate?.params === params ? serverEstimate : null
}
