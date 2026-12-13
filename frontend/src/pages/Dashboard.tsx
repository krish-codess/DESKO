import { Carousel } from '@/components/carousel/Carousel'

/** App-mode board: the same carousel as desk mode, inside the app shell. */
export default function Dashboard() {
  return (
    <div className="mx-auto h-full max-w-5xl">
      <Carousel />
    </div>
  )
}
