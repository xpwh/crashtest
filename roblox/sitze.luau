-- Datamodel: Server, im laufenden Playtest. Setzt den Spieler auf jeden Sitz, lässt ihn aufstehen und einmal im Sitzen sterben.
local HOECHSTENS = 25

local HttpService = game:GetService("HttpService")
local player = game:GetService("Players"):GetPlayers()[1] or error("Kein Spieler im Playtest")

local function ready()
	local limit = os.clock() + 20
	while os.clock() < limit do
		local character = player.Character
		local humanoid = character and character.Parent and character:FindFirstChildOfClass("Humanoid")
		if humanoid and humanoid.Health > 0 and humanoid.RootPart then return humanoid end
		task.wait(0.1)
	end
	return nil
end

local seats = {}
for _, item in workspace:GetDescendants() do
	if item:IsA("Seat") or item:IsA("VehicleSeat") then table.insert(seats, item) end
end
local result = { sitze = #seats, geprueft = 0, funde = {}, haengt = false }
if #seats == 0 then result.offen = "Das Spiel hat keine Sitze" return HttpService:JSONEncode(result) end
local function note(seat, text) table.insert(result.funde, { sitz = seat:GetFullName(), problem = text }) end

for index, seat in seats do
	if index > HOECHSTENS then break end
	if not seat:IsDescendantOf(workspace) or seat.Occupant then continue end
	local humanoid = ready()
	if not humanoid then result.haengt = true break end
	result.geprueft += 1
	local start = seat.Position
	humanoid.RootPart.CFrame = seat.CFrame + Vector3.new(0, 4, 0)
	task.wait(0.2)
	seat:Sit(humanoid)
	task.wait(0.5)
	if humanoid.SeatPart ~= seat then
		note(seat, if seat.Disabled then "ist abgeschaltet" else "nimmt niemanden an")
		continue
	end
	if (seat.Position - start).Magnitude > 20 then note(seat, "springt beim Hinsetzen weg") end
	humanoid.Sit = false
	task.wait(1)
	if humanoid.Health <= 0 or not humanoid.RootPart then
		note(seat, "tötet beim Aufstehen")
	elseif humanoid.SeatPart then
		note(seat, "lässt niemanden mehr aufstehen")
	elseif (humanoid.RootPart.Position - seat.Position).Magnitude > 60 then
		note(seat, "schleudert den Spieler beim Aufstehen weg")
	end
end

local humanoid = ready()
local last
for _, seat in seats do
	if seat:IsDescendantOf(workspace) and not seat.Disabled and not seat.Occupant then last = seat break end
end
if humanoid and last then
	local speed = humanoid.WalkSpeed
	last:Sit(humanoid)
	task.wait(0.5)
	humanoid.Health = 0
	task.wait(1)
	local fresh = ready()
	result.lebtNachTodImSitz = fresh ~= nil
	task.wait(1)
	if last:IsDescendantOf(workspace) and last.Occupant then note(last, "bleibt nach dem Tod besetzt") end
	if fresh then result.tempo = { vorher = speed, nachher = fresh.WalkSpeed } end
end
return HttpService:JSONEncode(result)
