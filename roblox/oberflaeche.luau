-- Datamodel: Client, im laufenden Playtest. Prüft die sichtbare Oberfläche. Für jedes Menü einmal, solange es offen ist.
local HttpService = game:GetService("HttpService")
local gui = game:GetService("Players").LocalPlayer:WaitForChild("PlayerGui")
local screen = workspace.CurrentCamera.ViewportSize
local found = {}

local function visible(item)
	local up = item
	while up and up ~= gui do
		if up:IsA("GuiObject") and not up.Visible then return false end
		if up:IsA("LayerCollector") and not up.Enabled then return false end
		up = up.Parent
	end
	return true
end
local function add(kind, item)
	if #found < 80 then table.insert(found, { art = kind, ort = item:GetFullName() }) end
end

for _, item in gui:GetDescendants() do
	if not item:IsA("GuiObject") or not item:FindFirstAncestorWhichIsA("ScreenGui") or not visible(item) then continue end
	local from, size = item.AbsolutePosition, item.AbsoluteSize
	if (item:IsA("TextLabel") or item:IsA("TextButton")) and item.Text ~= "" and not item.TextFits then add("Text passt nicht", item) end
	if item:IsA("GuiButton") then
		if math.min(size.X, size.Y) < 40 then add("Knopf zu klein für Finger", item) end
		local scrolls = item:FindFirstAncestorWhichIsA("ScrollingFrame")
		if not scrolls and (from.X + size.X / 2 < 0 or from.X + size.X / 2 > screen.X or from.Y + size.Y / 2 > screen.Y) then add("Knopf außerhalb des Bildschirms", item) end
	end
end
return HttpService:JSONEncode({ bildschirm = { screen.X, screen.Y }, funde = found })
