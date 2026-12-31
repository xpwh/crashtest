-- Datamodel: Server, im laufenden Playtest. Stößt alles an, was nicht verankert ist: Was fliegt aus der Karte, und hält der Server das aus?
local WELLEN = 3
local TEMPO = 40
local HOECHSTENS = 400

local HttpService = game:GetService("HttpService")
local RunService = game:GetService("RunService")
local random = Random.new(1)

local function rate()
	local sum, worst = 0, 0
	for _ = 1, 90 do
		local delta = RunService.Heartbeat:Wait()
		sum += delta
		worst = math.max(worst, delta)
	end
	return { takt = math.round(90 / sum), laengsterRuckMs = math.round(worst * 1000) }
end

local parts, seen = {}, {}
for index, item in workspace:GetDescendants() do
	if index % 5000 == 0 then task.wait() end
	if #parts >= HOECHSTENS then break end
	if not item:IsA("BasePart") or item.Anchored then continue end
	local model = item:FindFirstAncestorWhichIsA("Model")
	if model and model:FindFirstChildOfClass("Humanoid") then continue end
	local root = item.AssemblyRootPart
	if not root or root.Anchored or seen[root] then continue end
	seen[root] = true
	table.insert(parts, { teil = root, name = root:GetFullName(), ort = root.Position })
end

local result = { gruppen = #parts, vorher = rate(), wellen = {}, verschwunden = {}, weitWeg = {} }
if #parts == 0 then result.offen = "Alles ist verankert" return HttpService:JSONEncode(result) end

for _ = 1, WELLEN do
	for _, entry in parts do
		local part = entry.teil
		if part:IsDescendantOf(workspace) and not part.Anchored then
			part:ApplyImpulse(Vector3.new(random:NextNumber(-1, 1), 1, random:NextNumber(-1, 1)) * part.AssemblyMass * TEMPO)
		end
	end
	table.insert(result.wellen, rate())
	task.wait(2)
end
task.wait(3)
for _, entry in parts do
	if not entry.teil:IsDescendantOf(workspace) then
		if #result.verschwunden < 30 then table.insert(result.verschwunden, entry.name) end
	elseif (entry.teil.Position - entry.ort).Magnitude > 150 and #result.weitWeg < 30 then
		table.insert(result.weitWeg, entry.name)
	end
end
result.nachher = rate()
return HttpService:JSONEncode(result)
