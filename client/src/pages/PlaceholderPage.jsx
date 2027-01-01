import { Layers } from 'lucide-react'
import { Badge, Card, CardContent, EmptyState, PageHeader } from '../components/ui'

export function PlaceholderPage({ item }) {
  const Icon = item.icon || Layers

  return (
    <div>
      <PageHeader
        title={item.label}
        description={item.description}
        badge={
          <Badge variant="primary" dot>
            {item.moduleLabel}
          </Badge>
        }
      />

      <Card>
        <CardContent>
          <EmptyState
            icon={<Icon className="h-5 w-5 text-blue-400" />}
            title={`${item.label} is not yet implemented`}
            description="This route placeholder is wired into the SourceGuard AI foundation shell. Functionality and live backend integration will be added in an upcoming frontend module."
          />
        </CardContent>
      </Card>
    </div>
  )
}
