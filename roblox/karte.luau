-- Datamodel: Server, im laufenden Playtest. Sucht Löcher, Scheinböden, blockierte Spawns und unerreichbare Dinge. Ändert nichts.
local RASTER = 45

local HttpService = game:GetService("HttpService")
local PathfindingService = game:GetService("PathfindingService")
local result = { loecher = {}, scheinboeden = {}, unsichtbareWaende = {}, spawnBlockiert = {}, unerreichbar = {}, geprueft = 0 }

local function where(position) return { math.round(position.X), math.round(position.Y), math.round(position.Z) } end
local function add(list, item, position) if #list < 25 then table.insert(list, { ort = item, position = where(position) }) end end
local function isCharacter(item)
	local model = item:FindFirstAncestorWhichIsA("Model")
	return model ~= nil and model:FindFirstChildOfClass("Humanoid") ~= nil
end

local low, high = Vector3.new(math.huge, math.huge, math.huge), Vector3.new(-math.huge, -math.huge, -math.huge)
local spawns, goals = {}, {}
for index, item in workspace:GetDescendants() do
	if index % 2000 == 0 then task.wait() end
	if item:IsA("ProximityPrompt") or item:IsA("ClickDetector") then
		local holder = item:FindFirstAncestorWhichIsA("BasePart")
		if holder then table.insert(goals, holder) end
	end
	if not item:IsA("BasePart") or item:IsA("Terrain") or isCharacter(item) then continue end
	if item:IsA("SpawnLocation") then table.insert(spawns, item) end
	local flat = item.Size.X >= 8 and item.Size.Z >= 8 and item.Size.Y <= 4 and item.CFrame.UpVector.Y > 0.9
	if item.CanCollide then
		if item.Anchored and item.Size.Magnitude < 4000 then
			low = Vector3.new(math.min(low.X, item.Position.X), math.min(low.Y, item.Position.Y), math.min(low.Z, item.Position.Z))
			high = Vector3.new(math.max(high.X, item.Position.X), math.max(high.Y, item.Position.Y), math.max(high.Z, item.Position.Z))
		end
		if item.Transparency >= 1 and item.Size.Magnitude > 12 then add(result.unsichtbareWaende, item:GetFullName(), item.Position) end
	elseif flat and item.Transparency < 0.5 and not workspace:Raycast(item.Position, Vector3.new(0, -12, 0)) then
		add(result.scheinboeden, item:GetFullName(), item.Position)
	end
end

-- Rasterstrahlen von oben. Ein Loch zählt nur, wenn in allen vier Richtungen wieder Boden kommt. Benachbarte Punkte werden ein Fund.
if low.X < high.X and low.Z < high.Z then
	local ground, hole = {}, {}
	local stepX, stepZ = (high.X - low.X) / RASTER, (high.Z - low.Z) / RASTER
	for x = 0, RASTER do
		ground[x], hole[x] = {}, {}
		for z = 0, RASTER do
			local from = Vector3.new(low.X + x * stepX, high.Y + 200, low.Z + z * stepZ)
			ground[x][z] = workspace:Raycast(from, Vector3.new(0, -(high.Y - low.Y + 600), 0)) ~= nil
			result.geprueft += 1
		end
		task.wait()
	end
	for x = 1, RASTER - 1 do
		for z = 1, RASTER - 1 do
			if ground[x][z] then continue end
			local west, east, north, south = false, false, false, false
			for i = 0, x - 1 do west = west or ground[i][z] end
			for i = x + 1, RASTER do east = east or ground[i][z] end
			for i = 0, z - 1 do north = north or ground[x][i] end
			for i = z + 1, RASTER do south = south or ground[x][i] end
			hole[x][z] = west and east and north and south
		end
	end
	for x = 1, RASTER - 1 do
		for z = 1, RASTER - 1 do
			if not hole[x][z] then continue end
			local open, size, sumX, sumZ = { { x, z } }, 0, 0, 0
			hole[x][z] = false
			while #open > 0 do
				local spot = table.remove(open) :: { number }
				size, sumX, sumZ = size + 1, sumX + spot[1], sumZ + spot[2]
				for _, step in { { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 } } do
					local nextX, nextZ = spot[1] + step[1], spot[2] + step[2]
					if hole[nextX] and hole[nextX][nextZ] then
						hole[nextX][nextZ] = false
						table.insert(open, { nextX, nextZ })
					end
				end
			end
			add(result.loecher, `etwa {math.round(size * stepX * stepZ)} Quadratstuds`, Vector3.new(low.X + sumX / size * stepX, high.Y, low.Z + sumZ / size * stepZ))
		end
	end
end

for _, spawn in spawns do
	for _, part in workspace:GetPartBoundsInBox(spawn.CFrame + Vector3.new(0, spawn.Size.Y / 2 + 3.2, 0), Vector3.new(3, 5, 3)) do
		if part.CanCollide and part ~= spawn and not isCharacter(part) then add(result.spawnBlockiert, spawn:GetFullName() .. " durch " .. part.Name, spawn.Position) break end
	end
end

local start = if spawns[1] then spawns[1].Position + Vector3.new(0, 3, 0) else nil
for index, goal in goals do
	if not start or index > 40 then break end
	local path = PathfindingService:CreatePath({ AgentCanJump = true })
	local ok = pcall(function() path:ComputeAsync(start, goal.Position) end)
	if not ok or path.Status ~= Enum.PathStatus.Success then add(result.unerreichbar, goal:GetFullName(), goal.Position) end
end
return HttpService:JSONEncode(result)
