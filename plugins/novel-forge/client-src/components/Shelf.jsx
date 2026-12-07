// 书架容器：将数据动作接到项目列表。
import React from 'react'
import { useShelf } from '../data/use-shelf.js'
import { ProjectList } from './ProjectList.jsx'

export function Shelf({ onOpen, onNew, notify }) {
  const { projects, loading, error, busyId, onContinue, onDelete, retry } = useShelf(onOpen, notify)

  return React.createElement(ProjectList, {
    projects,
    loading,
    error,
    busyId,
    onCreate: onNew,
    onOpen: project => onOpen(project.id),
    onContinue,
    onDelete,
    onRetry: retry,
  })
}
