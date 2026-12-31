-- Datamodel: Server, im laufenden Playtest. Bringt den Spieler in schneller Folge an weit entfernte Stellen der Karte. Findet Skripte, die Teile erwarten, die noch nicht nachgeladen sind.
-- Die Fehler dazu stehen beim Client: danach get_console_output lesen und auf "Infinite yield possible" und "is not a valid member" achten.
local ZIELE = 10
local PAUSE = 2

local HttpService = game:GetService("HttpService")
local player = game:GetService("Players"):GetPlayers()[1] or error("Kein Spieler im Playtest")

local function character()
	local limit = os.clock() + 20
	while os.clock() < limit do
		local model = player.Character
		local humanoid = model and model.Parent and model:FindFirstChildOfClass("Humanoid")
		if humanoid and humanoid.Health > 0 then return model, humanoid end
		task.wait(0.1)
	end
	return nil, nil
end

local floors = {}
for index, part in workspace:GetDescendants() do
	if index % 5000 == 0 then task.wait() end
	if part:IsA("BasePart") and part.Anchored and part.CanCollide and part.Size.X >= 8 and part.Size.Z >= 8 and part.CFrame.UpVector.Y > 0.95 then
		-- Nur Böden mit Platz darüber, sonst landet der Spieler in einer Wand.
		local top = part.Position + Vector3.new(0, part.Size.Y / 2 + 0.1, 0)
		if not workspace:Raycast(top, Vector3.new(0, 8, 0)) then table.insert(floors, top) end
	end
	if #floors >= 3000 then break end
end

local result = { streaming = workspace.StreamingEnabled, ziele = {}, gestuerzt = 0, haengt = false }
local model = character()
if not model or #floors == 0 then result.offen = "Kein Boden oder kein Charakter gefunden" return HttpService:JSONEncode(result) end

-- Immer der Boden, der von allen bisherigen Stellen am weitesten weg ist.
local visited = { model:GetPivot().Position }
for _ = 1, math.min(ZIELE, #floors) do
	local best, distance = nil, 0
	for _, floor in floors do
		local nearest = math.huge
		for _, old in visited do nearest = math.min(nearest, (old - floor).Magnitude) end
		if nearest > distance then best, distance = floor, nearest end
	end
	if not best then break end
	table.insert(visited, best)
	local body, humanoid = character()
	if not body then result.haengt = true break end
	body:PivotTo(CFrame.new(best + Vector3.new(0, 4, 0)))
	local paused = 0
	local stop = os.clock() + PAUSE
	while os.clock() < stop do
		local delta = task.wait()
		if player.GameplayPaused then paused += delta end
	end
	local alive = humanoid.Health > 0 and body.Parent ~= nil
	local fell = not alive or body:GetPivot().Position.Y < best.Y - 10
	if fell then result.gestuerzt += 1 end
	table.insert(result.ziele, { ort = { math.round(best.X), math.round(best.Y), math.round(best.Z) }, entfernung = math.round(distance), gestuerzt = fell, ladepause = math.round(paused * 10) / 10 })
end
return HttpService:JSONEncode(result)
