-- Datamodel: Client, im laufenden Playtest. Macht sichtbare Texte so lang wie in anderen Sprachen und Zahlen so groß wie nach langer Spielzeit. Danach steht alles wieder wie vorher.
local HttpService = game:GetService("HttpService")
local gui = game:GetService("Players").LocalPlayer:WaitForChild("PlayerGui")
local result = { geprueft = 0, schonVorher = 0, funde = {} }

local function visible(item)
	local up = item
	while up and up ~= gui do
		if up:IsA("GuiObject") and not up.Visible then return false end
		if up:IsA("LayerCollector") and not up.Enabled then return false end
		up = up.Parent
	end
	return true
end

for _, item in gui:GetDescendants() do
	if not (item:IsA("TextLabel") or item:IsA("TextButton")) or item.Text == "" or not visible(item) then continue end
	if not item.TextFits then result.schonVorher += 1 continue end
	local old = item.Text
	local number = string.match(old, "%d") ~= nil
	local new = if number then string.gsub(old, "%d[%d%.,]*", "999.999.999") else old .. string.rep("n", math.max(2, math.ceil((utf8.len(old) or #old) * 0.4)))
	item.Text = new
	task.wait()
	result.geprueft += 1
	if item.Text == new then
		if not item.TextFits and #result.funde < 60 then table.insert(result.funde, { art = if number then "große Zahl passt nicht" else "längerer Text passt nicht", ort = item:GetFullName(), text = string.sub(old, 1, 60) }) end
		item.Text = old
	end -- sonst hat das Spiel den Text inzwischen selbst geändert, dann bleibt seiner stehen
end
return HttpService:JSONEncode(result)
