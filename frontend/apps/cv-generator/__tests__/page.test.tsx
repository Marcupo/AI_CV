import { render, screen } from "@testing-library/react"
import CVGenerator from "../page"

test("renders CVGenerator heading", () => {
  render(<CVGenerator />)
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Générateur de CV")
})